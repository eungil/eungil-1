import Foundation
import CoreGraphics
#if canImport(MediaIntelligence)
import MediaIntelligence
#endif

/// iOS 27 MediaIntelligence의 FaceGroupAnalyzer로 사람 얼굴을 묶는다. 사진 원본은 나가지 않는다.
/// 입력은 512px 썸네일을 임시 폴더에 원자적으로 쓴 JPEG 파일 URL이다(Kind는 url뿐이라 PHAsset을 직접 넘기지 못한다).
/// 인스턴스는 프로세스에 하나만 둔다. 둘 이상이면 Core Data 모델을 두 번 등록해 앱이 죽는다(포럼 840889).
/// 작업 폴더는 Application Support/CalendarCore/facegroups이고 백업에서 뺀다.
/// 엔티티 id가 재실행 뒤에도 같은지는 문서에 없다. 그래서 주인공과 엔티티의 대응은 Subjects가 자산 집합 겹침으로 맞춘다.
enum FaceGroups {
  struct Input: Sendable {
    /// 사진 보관함 localIdentifier (asset id로 쓴다)
    let assetId: String
    /// 임시 폴더에 다 쓴 썸네일 JPEG
    let url: URL
  }

  struct Face: Sendable {
    let assetId: String
    let entityId: String?
    /// 정규화 좌표, 왼쪽 위가 원점
    let bounds: CGRect
  }

  struct Output: Sendable {
    let faces: [Face]
    /// 엔티티 id → 그 사람이 나온 갤러리 전체 자산 id (찾기 표본만이 아님)
    let entityAssets: [String: [String]]
  }

  /// 이 빌드가 FaceGroupAnalyzer를 컴파일했고 기기가 iOS 27 이상일 때만 true
  static var isAvailable: Bool {
    #if canImport(MediaIntelligence)
    if #available(iOS 27.0, *) { return true }
    #endif
    return false
  }

  /// 작업 폴더. 없으면 만들고 백업에서 뺀다
  static var workingDirectory: URL {
    let dir = AnalysisStore.directory.appendingPathComponent("facegroups", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    AnalysisStore.excludeFromBackup(dir)
    return dir
  }

  /// 갤러리에 이미 들어간 자산 id. 못 쓰면 nil
  static func knownAssetIds() async -> Set<String>? {
    #if canImport(MediaIntelligence)
    if #available(iOS 27.0, *) {
      return try? await FaceGroupRunner.shared.knownAssetIds()
    }
    #endif
    return nil
  }

  /// 새 자산을 넣고 묶은 뒤 wanted 자산의 얼굴과 엔티티 갤러리를 돌려준다. 실패하면 nil(지금 방식으로 묶는다)
  static func group(inputs: [Input], wanted: [String]) async -> Output? {
    #if canImport(MediaIntelligence)
    if #available(iOS 27.0, *) {
      return try? await FaceGroupRunner.shared.run(inputs: inputs, wanted: wanted)
    }
    #endif
    return nil
  }

  /// 찾기 한 번에 FaceGroupAnalyzer에 주는 시간(초). 30초 + 새 자산 한 장당 0.04초, 최소 60초.
  /// 1,500장이면 90초다. 0.04초는 추정치이고 실측이 없다(12/22 기준). 기기 로그가 나오면 맞춘다.
  static func budgetSeconds(freshCount: Int) -> Double {
    max(60, 30 + Double(freshCount) * 0.04)
  }

  enum Attempt<T: Sendable>: Sendable {
    case finished(T?)
    case timedOut
    case cancelled
  }

  /// 백그라운드 결과를 한 번 담는 칸
  private final class Slot<T: Sendable>: @unchecked Sendable {
    private let lock = NSLock()
    private var done = false
    private var value: T?

    func set(_ v: T?) {
      lock.lock(); defer { lock.unlock() }
      value = v
      done = true
    }

    func take() -> (done: Bool, value: T?) {
      lock.lock(); defer { lock.unlock() }
      return (done, value)
    }
  }

  /// op를 백그라운드 태스크로 돌리고 결과를 기다린다. 시간이 넘거나 isCancelled가 참이면 태스크를 취소하고 돌아간다.
  /// framework 호출은 취소로 멈추지 않을 수 있다. 그때도 actor 게이트는 호출마다 시간 제한을 받는다
  /// (대기 중인 호출은 취소된 태스크로 표시되어 본 작업 없이 나간다). 그래서 게이트가 영구 대기로 남지 않는다.
  static func attempt<T: Sendable>(
    seconds: Double,
    isCancelled: () -> Bool,
    _ op: @escaping @Sendable () async -> T?
  ) async -> Attempt<T> {
    let slot = Slot<T>()
    let task = Task { slot.set(await op()) }
    let deadline = Date().addingTimeInterval(seconds)
    while true {
      let state = slot.take()
      if state.done { return .finished(state.value) }
      if isCancelled() {
        task.cancel()
        return .cancelled
      }
      if Date() >= deadline {
        task.cancel()
        return .timedOut
      }
      do {
        try await Task.sleep(for: .milliseconds(200))
      } catch {
        task.cancel()
        return .cancelled
      }
    }
  }

  /// 앱을 켤 때 지난번에 못 지운 입력 폴더(tmp의 fgin-*)를 지운다. 모듈이 올라올 때 한 번 부른다
  static func cleanupStaleInputs() {
    let tmp = FileManager.default.temporaryDirectory
    let names = (try? FileManager.default.contentsOfDirectory(atPath: tmp.path)) ?? []
    for name in names where name.hasPrefix("fgin-") {
      try? FileManager.default.removeItem(at: tmp.appendingPathComponent(name))
    }
  }

  /// 캐시 지우기 때 갤러리를 지운다. 인스턴스를 놓고 작업 폴더 안 데이터를 지운다
  static func purge() async {
    #if canImport(MediaIntelligence)
    if #available(iOS 27.0, *) {
      await FaceGroupRunner.shared.purge()
    }
    #endif
  }
}

#if canImport(MediaIntelligence)
/// FaceGroupAnalyzer를 감싼 싱글턴. actor라서 호출이 한 번에 하나씩만 돈다.
@available(iOS 27.0, *)
actor FaceGroupRunner {
  static let shared = FaceGroupRunner()

  private var analyzer: FaceGroupAnalyzer?
  private var busy = false
  private var waiters: [CheckedContinuation<Void, Never>] = []

  /// actor는 await 중에 다른 호출이 끼어든다. 찾기, 갤러리 조회, 지우기를 한 번에 하나씩 줄 세운다.
  private func exclusive<T>(_ body: () async throws -> T) async rethrows -> T {
    if busy {
      await withCheckedContinuation { waiters.append($0) }
    } else {
      busy = true
    }
    defer {
      if waiters.isEmpty { busy = false } else { waiters.removeFirst().resume() }
    }
    return try await body()
  }

  private func instance() throws -> FaceGroupAnalyzer {
    if let analyzer { return analyzer }
    let a = try FaceGroupAnalyzer(workingDirectory: FaceGroups.workingDirectory)
    analyzer = a
    return a
  }

  func knownAssetIds() async throws -> Set<String> {
    try await exclusive {
      try Task.checkCancellation()
      let a = try self.instance()
      var out = Set<String>()
      for try await id in a.allAssetIDs {
        out.insert(id.rawValue)
      }
      return out
    }
  }

  func run(inputs: [FaceGroups.Input], wanted: [String]) async throws -> FaceGroups.Output {
    try await exclusive { try await self.runLocked(inputs: inputs, wanted: wanted) }
  }

  private func runLocked(inputs: [FaceGroups.Input], wanted: [String]) async throws -> FaceGroups.Output {
    // 게이트를 기다리는 동안 시간이 넘어 취소된 호출은 framework를 건드리지 않고 나간다
    try Task.checkCancellation()
    let a = try instance()
    if !inputs.isEmpty {
      let assets: [MediaIntelligenceImageAsset] = inputs.map { input in
        MediaIntelligenceImageAsset(id: MediaIntelligenceImageAsset.ID(input.assetId), kind: .url(input.url))
      }
      let added = try await a.insertOrUpdateAssets(assets)
      for try await _ in added {}
    }
    try await a.update()

    var faces: [FaceGroups.Face] = []
    let wantedIds = wanted.map { MediaIntelligenceImageAsset.ID($0) }
    let found = try a.fetchFaces(in: wantedIds)
    for try await pair in found {
      for f in pair.faces {
        faces.append(FaceGroups.Face(
          assetId: pair.assetID.rawValue,
          entityId: f.entityID?.rawValue,
          bounds: f.bounds
        ))
      }
    }

    var entityIds = Set<String>()
    for f in faces {
      if let e = f.entityId { entityIds.insert(e) }
    }
    var entityAssets: [String: [String]] = [:]
    if !entityIds.isEmpty {
      let entityIdList = entityIds.map { FaceGroupAnalyzer.Entity.ID(rawValue: $0) }
      let assetsByEntity = try a.fetchAssetIDs(for: entityIdList)
      for try await pair in assetsByEntity {
        entityAssets[pair.entityID.rawValue] = pair.assetIDs.map { $0.rawValue }
      }
    }
    return FaceGroups.Output(faces: faces, entityAssets: entityAssets)
  }

  func purge() async {
    await exclusive {
      self.analyzer = nil
      try? await FaceGroupAnalyzer.purge(workingDirectory: FaceGroups.workingDirectory)
    }
  }
}
#endif
