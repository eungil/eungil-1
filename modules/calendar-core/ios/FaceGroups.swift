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
///
/// 기다리는 시간과 작업은 분리한다(12/23). 분석 작업은 Task 하나로 돌고 호출한 쪽이 시간을 넘어도 취소하지 않는다.
/// 작업은 actor 게이트에서 한 번에 하나씩 돌고, 끝나면 넣은 자산을 `inserted.txt`에 적는다.
/// 그래서 다음 찾기는 이미 넣은 자산을 다시 넣지 않고 갱신과 조회만 한다.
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

  // MARK: 이미 넣은 자산 (분석기를 부르지 않고 파일로 기억한다)

  private static let knownLock = NSLock()
  private static var knownCache: Set<String>?

  private static var knownFile: URL {
    workingDirectory.appendingPathComponent("inserted.txt")
  }

  /// 잠금을 잡은 상태에서만 부른다
  private static func loadKnownLocked() -> Set<String> {
    if let knownCache { return knownCache }
    let text = (try? String(contentsOf: knownFile, encoding: .utf8)) ?? ""
    let set = Set(text.split(separator: "\n").map(String.init))
    knownCache = set
    return set
  }

  /// 지금까지 분석기에 넣은 자산 id 전체
  static func knownSnapshot() -> Set<String> {
    knownLock.lock(); defer { knownLock.unlock() }
    return loadKnownLocked()
  }

  /// 분석기에 넣기가 끝난 자산 id를 적는다. 다시 넣어도 해가 없지만(idempotent) 시간이 든다
  static func recordInserted(_ ids: [String]) {
    knownLock.lock(); defer { knownLock.unlock() }
    var set = loadKnownLocked()
    let before = set.count
    set.formUnion(ids)
    guard set.count != before else { return }
    knownCache = set
    try? set.sorted().joined(separator: "\n").write(to: knownFile, atomically: true, encoding: .utf8)
  }

  /// 캐시 지우기 때 기록을 지운다. 분석기 작업 폴더를 지우는 자리에서 같이 부른다
  static func clearKnown() {
    knownLock.lock(); defer { knownLock.unlock() }
    knownCache = []
    try? FileManager.default.removeItem(at: knownFile)
  }

  // MARK: 분석 작업

  /// 진행 중인 작업 하나. wanted는 찾기 표본, assets는 이 작업이 넣기로 한 자산이다 (QA-079)
  struct Job {
    let wanted: Set<String>
    let assets: Set<String>
    let freshCount: Int
    let task: Task<Output?, Never>
  }

  private static let jobLock = NSLock()
  /// 진행 중인 작업. 키는 작업 폴더 이름(fgin-...)이다. 폴더를 지울 때 함께 뺀다
  private static var jobs: [String: Job] = [:]
  /// 마지막으로 만든 작업. 새 작업은 이 작업 뒤에 돈다. 그래야 앞 작업이 넣은 자산을 뒤 작업이 보고 다시 넣지 않는다
  private static var tail: Task<Output?, Never>?

  /// 같은 표본(wanted 집합)의 작업이 돌고 있으면 그 작업을 돌려준다. 호출한 쪽은 썸네일을 다시 만들지 않는다
  static func runningJob(wanted: [String]) -> Job? {
    let key = Set(wanted)
    jobLock.lock(); defer { jobLock.unlock() }
    return jobs.values.first { $0.wanted == key }
  }

  /// 진행 중인 작업이 넣기로 한 자산. 새 찾기는 이 자산의 썸네일을 다시 만들지 않는다
  static func queuedAssetIds() -> Set<String> {
    jobLock.lock(); defer { jobLock.unlock() }
    return jobs.values.reduce(into: Set<String>()) { $0.formUnion($1.assets) }
  }

  /// 새 작업을 큐에 넣는다. 그사이 같은 표본의 작업이 생겼으면 그 작업에 합류한다(joined = true). 합류면 호출한 쪽은 입력 폴더를 지운다.
  /// 호출한 쪽이 기다리기를 그만둬도 작업은 끝까지 돈다. 작업이 끝나면 cleanup 폴더(썸네일)를 지운다.
  /// 쓸 수 없으면 nil(지금 방식으로 묶는다).
  static func startGroup(inputs: [Input], wanted: [String], cleanup: URL) -> (job: Job, joined: Bool)? {
    #if canImport(MediaIntelligence)
    if #available(iOS 27.0, *) {
      let key = Set(wanted)
      jobLock.lock(); defer { jobLock.unlock() }
      if let running = jobs.values.first(where: { $0.wanted == key }) {
        return (running, true)
      }
      // 큐에 서 있는 동안에도 앱 시작 정리가 이 폴더를 지우지 못하게 먼저 표시한다
      markActive(cleanup)
      let prev = tail
      let task = Task<Output?, Never> {
        _ = await prev?.value
        return try? await FaceGroupRunner.shared.run(inputs: inputs, wanted: wanted, cleanup: cleanup)
      }
      tail = task
      let job = Job(
        wanted: key,
        assets: Set(inputs.map { $0.assetId }),
        freshCount: inputs.count,
        task: task
      )
      jobs[cleanup.lastPathComponent] = job
      return (job, false)
    }
    #endif
    return nil
  }

  // MARK: 진행 중인 입력 폴더 (앱 시작 정리에서 뺀다, QA-068)

  private static let activeLock = NSLock()
  private static var activeNames = Set<String>()

  private static func markActive(_ dir: URL) {
    activeLock.lock(); defer { activeLock.unlock() }
    activeNames.insert(dir.lastPathComponent)
  }

  /// 작업이 끝난 뒤에만 부른다. 입력 폴더를 지우고 표시를 뺀다
  /// 잠금 순서는 jobLock, activeLock 순이다(startGroup과 같다)
  static func releaseInput(_ dir: URL) {
    jobLock.lock(); defer { jobLock.unlock() }
    activeLock.lock(); defer { activeLock.unlock() }
    try? FileManager.default.removeItem(at: dir)
    activeNames.remove(dir.lastPathComponent)
    jobs[dir.lastPathComponent] = nil
  }

  /// 찾기 한 번에 기다리는 시간(초). 120초 + 새 자산 한 장당 0.08초, 최대 240초.
  /// 0.08초는 추정치다(실측 없음, 12/23). 옛 0.04초보다 두 배 여유를 둔 값이다.
  /// 1,500장 첫 찾기는 240초다. 새 자산이 없을 때도 갱신과 조회에 120초를 준다.
  static func budgetSeconds(freshCount: Int) -> Double {
    min(240, 120 + Double(freshCount) * 0.08)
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

  /// job의 결과를 기다린다. 시간이 넘거나 취소되면 기다림만 그만두고 job은 건드리지 않는다.
  /// 기다리는 동안 onTick에 경과 비율(0 이상, 시간 초과 때 1 이상 가능)을 0.5초마다 알린다.
  static func waitFor<T: Sendable>(
    _ job: Task<T?, Never>,
    seconds: Double,
    isCancelled: () -> Bool,
    onTick: (Double) -> Void
  ) async -> Attempt<T> {
    let slot = Slot<T>()
    let watcher = Task { slot.set(await job.value) }
    let start = Date()
    while true {
      let state = slot.take()
      if state.done { return .finished(state.value) }
      if isCancelled() {
        watcher.cancel()
        return .cancelled
      }
      let elapsed = Date().timeIntervalSince(start)
      if elapsed >= seconds {
        watcher.cancel()
        return .timedOut
      }
      onTick(elapsed / seconds)
      do {
        try await Task.sleep(for: .milliseconds(500))
      } catch {
        watcher.cancel()
        return .cancelled
      }
    }
  }

  /// 앱을 켤 때 지난번에 못 지운 입력 폴더(tmp의 fgin-*)를 지운다. 모듈이 올라올 때 한 번 부른다
  static func cleanupStaleInputs() {
    let tmp = FileManager.default.temporaryDirectory
    let names = (try? FileManager.default.contentsOfDirectory(atPath: tmp.path)) ?? []
    // 잠금을 잡은 채로 지워, 그사이 표시되는 작업 폴더가 없게 한다
    activeLock.lock(); defer { activeLock.unlock() }
    for name in names where name.hasPrefix("fgin-") && !activeNames.contains(name) {
      try? FileManager.default.removeItem(at: tmp.appendingPathComponent(name))
    }
  }

  /// 캐시 지우기 때 갤러리를 지운다. 인스턴스를 놓고 작업 폴더 안 데이터와 넣은 자산 기록을 지운다
  static func purge() async {
    #if canImport(MediaIntelligence)
    if #available(iOS 27.0, *) {
      await FaceGroupRunner.shared.purge()
    }
    #endif
  }
}

#if canImport(MediaIntelligence)
/// FaceGroupAnalyzer를 감싼 싱글턴. 작업은 게이트에서 한 번에 하나씩 돈다.
@available(iOS 27.0, *)
actor FaceGroupRunner {
  static let shared = FaceGroupRunner()

  private var analyzer: FaceGroupAnalyzer?
  private var busy = false
  private var waiters: [CheckedContinuation<Void, Never>] = []

  /// 작업을 한 번에 하나씩 줄 세운다. 줄 서 있는 작업은 앞 작업이 끝나야 시작하므로 같은 자산을 두 번 넣지 않는다.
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

  /// 작업 하나. 이미 넣은 자산은 건너뛰고(넣기 기록), 새 자산만 넣은 뒤 갱신하고 얼굴을 읽는다.
  /// 끝나면 작업 폴더를 지운다. 작업 파일은 넣기가 끝난 뒤에만 지워진다.
  func run(inputs: [FaceGroups.Input], wanted: [String], cleanup: URL) async throws -> FaceGroups.Output {
    defer { FaceGroups.releaseInput(cleanup) }
    return try await exclusive { try await self.runLocked(inputs: inputs, wanted: wanted) }
  }

  private func runLocked(inputs: [FaceGroups.Input], wanted: [String]) async throws -> FaceGroups.Output {
    let a = try instance()
    // 줄 서 있는 동안 앞 작업이 넣은 자산은 이 시점 기록으로 건너뛴다. 썸네일 파일이 없는 자산도 뺀다
    let known = FaceGroups.knownSnapshot()
    let fresh = inputs.filter {
      !known.contains($0.assetId) && FileManager.default.fileExists(atPath: $0.url.path)
    }
    if !fresh.isEmpty {
      let assets: [MediaIntelligenceImageAsset] = fresh.map { input in
        MediaIntelligenceImageAsset(id: MediaIntelligenceImageAsset.ID(input.assetId), kind: .url(input.url))
      }
      let added = try await a.insertOrUpdateAssets(assets)
      for try await _ in added {}
      FaceGroups.recordInserted(fresh.map { $0.assetId })
    }
    try await a.update()

    let now = FaceGroups.knownSnapshot()
    let readyIds = wanted.filter { now.contains($0) }
    guard !readyIds.isEmpty else { return FaceGroups.Output(faces: [], entityAssets: [:]) }

    var faces: [FaceGroups.Face] = []
    let wantedIds = readyIds.map { MediaIntelligenceImageAsset.ID($0) }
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
      FaceGroups.clearKnown()
      try? await FaceGroupAnalyzer.purge(workingDirectory: FaceGroups.workingDirectory)
    }
  }
}
#endif
