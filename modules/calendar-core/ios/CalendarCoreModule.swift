import Foundation
import ExpoModulesCore
@preconcurrency import Photos

// MARK: - JS에서 넘어오는 객체

struct DateRangeRecord: Record {
  @Field var from: String = ""
  @Field var to: String = ""
}

struct RankRequestRecord: Record {
  @Field var from: String = ""
  @Field var to: String = ""
  @Field var subjectIds: [String] = []
  @Field var mode: String = "me"
}

struct ListQueryRecord: Record {
  @Field var year: Int = 2026
  @Field var month: Int = 1
  /// 마지막 추천의 주인공 사진 전체로 거른다 (subjectId가 비었을 때만). 그 집합이 비면(추천 전, 주인공 없음) 전체가 아니라 빈 목록
  @Field var subjectOnly: Bool = false
  /// 빈 문자열이면 거르지 않는다. 있으면 그 주인공이 나온 사진만 (마지막 추천 기준, 없으면 빈 목록)
  @Field var subjectId: String = ""
  @Field var offset: Int = 0
  @Field var limit: Int = 60
}

struct PageSpecRecord: Record {
  @Field var preset: String = "wall-a4"
  @Field var widthMm: Double = 210
  @Field var heightMm: Double = 297
  @Field var bleedMm: Double = 2
  @Field var safeMm: Double = 5
  @Field var photoWidthMm: Double = 210
  @Field var photoHeightMm: Double = 160
}

// MARK: - 오류

final class PermissionDeniedException: Exception {
  override var reason: String { "PERMISSION_DENIED: photo library access is denied" }
}

final class CancelledException: Exception {
  override var reason: String { "CANCELLED: the job was cancelled" }
}

final class InvalidRangeException: GenericException<String> {
  override var reason: String { "Invalid date range: \(param)" }
}

final class AssetNotFoundException: GenericException<String> {
  override var reason: String { "Photo not found: \(param)" }
}

// MARK: - 취소 가능한 작업 목록

final class JobRegistry {
  private var cancelled = Set<String>()
  private let lock = NSLock()

  func cancel(_ id: String) {
    lock.lock(); defer { lock.unlock() }
    cancelled.insert(id)
  }

  func isCancelled(_ id: String) -> Bool {
    lock.lock(); defer { lock.unlock() }
    return cancelled.contains(id)
  }

  func finish(_ id: String) {
    lock.lock(); defer { lock.unlock() }
    cancelled.remove(id)
  }
}

// MARK: - 주인공 찾기 작업 공유 (B 미리 찾기)

/// 주인공 찾기 작업 하나. 같은 기간(범위와 limit)으로 다시 부르면 이 작업에 합류한다(다시 찾지 않는다).
/// 다른 기간이면 옛 작업을 취소하고 새로 시작한다. 합류한 호출의 jobId는 aliases에 넣어 같은 작업으로 취소된다.
final class SubjectJob {
  let key: String
  let jobId: String
  var aliases = Set<String>()
  var finished = false
  var task: Task<[SubjectSummary], Error>?

  init(key: String, jobId: String) {
    self.key = key
    self.jobId = jobId
  }
}

final class SubjectJobs {
  private let jobs: JobRegistry
  private var running: SubjectJob?
  private let lock = NSLock()

  init(jobs: JobRegistry) {
    self.jobs = jobs
  }

  /// 같은 키의 작업이 돌고 있으면 합류하고, 아니면 옛 작업을 취소한 뒤 새로 시작한다.
  /// 반환값의 activeJobId는 진행률 이벤트가 나오는 jobId다(합류했으면 처음 시작한 쪽의 id).
  func start(
    key: String,
    jobId: String,
    work: @escaping @Sendable () async throws -> [SubjectSummary]
  ) -> (task: Task<[SubjectSummary], Error>, activeJobId: String) {
    lock.lock(); defer { lock.unlock() }
    var previous: Task<[SubjectSummary], Error>?
    if let r = running, !r.finished, let task = r.task {
      // 취소가 걸린 작업에는 합류하지 않는다. 합류하면 곧 CANCELLED를 받아 새 찾기가 멈춘 채로 남는다
      if r.key == key, !jobs.isCancelled(r.jobId) {
        r.aliases.insert(jobId)
        return (task, r.jobId)
      }
      jobs.cancel(r.jobId)
      previous = task
    }
    let job = SubjectJob(key: key, jobId: jobId)
    running = job
    // 옛 작업이 끝난 뒤에 시작한다. 두 작업이 사진 DB(period_cache, subjects)를 동시에 고치지 않게 한다
    // Task 클로저는 동시 실행 코드라 var를 캡처하면 Swift 5에서도 컴파일 오류다. let으로 옮겨 넘긴다
    let waitFor = previous
    job.task = Task {
      defer { self.finish(job) }
      _ = try? await waitFor?.value
      return try await work()
    }
    return (job.task!, jobId)
  }

  /// 실행 중인 같은 키의 jobId (없으면 nil). JS가 진행률 이벤트를 받을 id를 알 때 쓴다.
  func activeJobId(key: String) -> String? {
    lock.lock(); defer { lock.unlock() }
    guard let r = running, !r.finished, r.key == key else { return nil }
    return r.jobId
  }

  /// 취소 요청 id를 작업 id로 바꾼다. 합류한 jobId도 같은 작업을 가리킨다.
  func resolve(_ jobId: String) -> String {
    lock.lock(); defer { lock.unlock() }
    if let r = running, r.aliases.contains(jobId) { return r.jobId }
    return jobId
  }

  private func finish(_ job: SubjectJob) {
    lock.lock(); defer { lock.unlock() }
    job.finished = true
    if running === job { running = nil }
    jobs.finish(job.jobId)
  }
}

// MARK: - 모듈

public class CalendarCoreModule: Module {
  private let jobs = JobRegistry()
  private lazy var subjectJobs = SubjectJobs(jobs: jobs)

  public func definition() -> ModuleDefinition {
    Name("CalendarCore")

    Events("onScanProgress", "onAnalyzeProgress", "onRenderProgress")

    // 모듈이 올라올 때 분석 저장소를 연다. 옛 버전 썸네일 이전(REV-1218-01)이 JS가 주인공 얼굴을 읽기 전에 끝나게 한다
    OnCreate {
      _ = AnalysisStore.shared
      // 지난번 찾기가 중간에 끊겨 tmp에 남은 FaceGroupAnalyzer 입력 폴더를 지운다
      FaceGroups.cleanupStaleInputs()
    }

    AsyncFunction("requestPhotoAccess") { () async -> String in
      let status = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
      switch status {
      case .authorized: return "full"
      case .limited: return "limited"
      default: return "denied"
      }
    }

    AsyncFunction("scanLibrary") { (range: DateRangeRecord, jobId: String) throws -> [String: Any] in
      try self.ensureAccess()
      return try self.scan(range: range, jobId: jobId)
    }

    AsyncFunction("listAssets") { (query: ListQueryRecord) throws -> [[String: Any]] in
      try self.ensureAccess()
      return try self.list(query: query)
    }

    AsyncFunction("checkPrint") { (assetId: String, crop: [Double], page: PageSpecRecord) throws -> [String: Any] in
      try self.ensureAccess()
      guard let asset = PHAsset.fetchAssets(withLocalIdentifiers: [assetId], options: nil).firstObject else {
        throw AssetNotFoundException(assetId)
      }
      let cropW = crop.count == 4 ? crop[2] : 1
      let cropH = crop.count == 4 ? crop[3] : 1
      let pxW = Double(asset.pixelWidth) * cropW
      let pxH = Double(asset.pixelHeight) * cropH
      let dpi = min(pxW / (page.photoWidthMm / 25.4), pxH / (page.photoHeightMm / 25.4))
      let level = dpi >= 250 ? "ok" : (dpi >= 150 ? "warn" : "bad")
      return ["dpi": Int(dpi.rounded()), "level": level]
    }

    // 합류한 jobId로 취소하면 공유 작업 전체가 멈춘다(같은 작업을 기다리는 모든 호출이 CANCELLED를 받는다)
    AsyncFunction("cancel") { (jobId: String) in
      self.jobs.cancel(self.subjectJobs.resolve(jobId))
    }

    // 같은 범위와 limit이면 실행 중인 찾기에 합류하고 결과를 같이 받는다. 다른 범위면 옛 찾기를 취소하고 새로 찾는다.
    // 끝난 같은 범위는 기간별 캐시에서 바로 돌려준다(사진첩이 안 바뀐 동안).
    // keep은 이 프로젝트가 고른 주인공 id. 같은 기간이 합류 중이면 처음 시작한 호출의 keep을 쓴다
    AsyncFunction("detectSubjects") { (range: DateRangeRecord, limit: Int, jobId: String, keep: [String]) async throws -> [[String: Any]] in
      try self.ensureAccess()
      let n = max(1, limit)
      let key = Self.subjectKey(range, limit: n)
      // 이 호출이 작업을 시작할 때만 아래 클로저가 돈다. 그때 이 호출의 jobId가 진행률 id다
      let (task, _) = self.subjectJobs.start(key: key, jobId: jobId) {
        let (assets, monthIndex) = try self.rangeAssets(range)
        return try await Subjects.detect(
          assets: assets,
          monthIndex: monthIndex,
          limit: n,
          key: key,
          keep: keep,
          progress: { done, total in self.sendEvent("onAnalyzeProgress", ["jobId": jobId, "done": done, "total": total]) },
          isCancelled: { self.jobs.isCancelled(jobId) }
        )
      }
      let list = try await task.value
      return list.map { Subjects.json($0) }
    }

    // 같은 범위와 limit으로 돌고 있는 찾기의 jobId (없으면 null). 진행률 이벤트를 받을 때 쓴다
    AsyncFunction("currentSubjectJob") { (range: DateRangeRecord, limit: Int) -> String? in
      self.subjectJobs.activeJobId(key: Self.subjectKey(range, limit: max(1, limit)))
    }

    AsyncFunction("registerSubject") { (assetIds: [String]) async throws -> [String: Any] in
      try self.ensureAccess()
      return try await Subjects.register(assetIds: assetIds)
    }

    // JS가 고른 주인공을 확정할 때 부른다. 고정된 주인공은 다음 찾기에서도 id가 유지되고 빠지지 않는다 (QA-056)
    AsyncFunction("pinSubjects") { (ids: [String]) in
      AnalysisStore.shared.pin(ids)
    }

    // 달력 삭제 때 부른다. JS가 다른 저장 달력이 쓰는 id를 빼고 보낸다. 주인공 기록, 썸네일 파일, 지운 id를 담은 기간 캐시를 지운다
    AsyncFunction("releaseSubjects") { (ids: [String]) in
      AnalysisStore.shared.release(ids: ids)
    }

    // 점수식 S = 0.30Q + 0.30P + 0.20U + 0.20E, 월별 후보 5장
    AsyncFunction("rankMonths") { (req: RankRequestRecord, jobId: String) async throws -> [[String: Any]] in
      try self.ensureAccess()
      defer { self.jobs.finish(jobId) }
      var range = DateRangeRecord()
      range.from = req.from
      range.to = req.to
      let (assets, monthIndex) = try self.rangeAssets(range)
      return try await Ranker.rank(
        assets: assets,
        monthIndex: monthIndex,
        subjectIds: req.subjectIds,
        mode: req.mode,
        progress: { done, total in self.sendEvent("onAnalyzeProgress", ["jobId": jobId, "done": done, "total": total]) },
        isCancelled: { self.jobs.isCancelled(jobId) }
      )
    }

    // iCloud 원본 다운로드 (PHImageRequestOptions.isNetworkAccessAllowed)
    AsyncFunction("prepareOriginal") { (assetId: String) async throws -> [String: Any] in
      try self.ensureAccess()
      guard let asset = PhotoLoader.asset(assetId) else { throw AssetNotFoundException(assetId) }
      let url = try await PhotoLoader.prepareOriginal(asset)
      return ["uri": url.absoluteString, "width": asset.pixelWidth, "height": asset.pixelHeight]
    }

    // UIGraphicsPDFRenderer로 300dpi PDF, 재단 여백 포함
    AsyncFunction("renderPdf") { (projectJson: String, page: PageSpecRecord, jobId: String) async throws -> [String: Any] in
      try self.ensureAccess()
      defer { self.jobs.finish(jobId) }
      let project = try RenderProject.decode(projectJson)
      let spec = RenderProject.Page(
        preset: page.preset,
        widthMm: page.widthMm,
        heightMm: page.heightMm,
        bleedMm: page.bleedMm,
        safeMm: page.safeMm,
        photoWidthMm: page.photoWidthMm,
        photoHeightMm: page.photoHeightMm
      )
      return try await Renderer.renderPdf(
        project: project,
        page: spec,
        progress: { done, total in self.sendEvent("onRenderProgress", ["jobId": jobId, "done": done, "total": total]) },
        isCancelled: { self.jobs.isCancelled(jobId) }
      )
    }

    AsyncFunction("renderPreview") { (projectJson: String, pageIndex: Int) async throws -> String in
      try self.ensureAccess()
      let project = try RenderProject.decode(projectJson)
      return try await Renderer.renderPreview(
        project: project,
        index: min(max(0, pageIndex), Renderer.pageCount - 1)
      )
    }

    AsyncFunction("clearCache") { () async -> Void in
      AnalysisStore.shared.clear()
      // 주인공 대응 기록을 지웠으므로 FaceGroupAnalyzer 갤러리도 같이 지운다(작업 폴더 데이터)
      await FaceGroups.purge()
      for dir in [PhotoLoader.originalsDirectory, Renderer.previewsDirectory, Renderer.exportsDirectory] {
        try? FileManager.default.removeItem(at: dir)
      }
    }
  }

  /// 같은 기간과 같은 limit은 같은 찾기다. 찾기 작업과 기간별 캐시가 이 키로 나뉜다
  static func subjectKey(_ range: DateRangeRecord, limit: Int) -> String {
    "\(range.from)~\(range.to)#\(limit)"
  }

  // MARK: - 구현

  private func ensureAccess() throws {
    let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
    guard status == .authorized || status == .limited else {
      throw PermissionDeniedException()
    }
  }

  /// 날짜 기준은 Asia/Seoul (CalendarRules 참고)
  private static var dayFormatter: DateFormatter { CalendarRules.dayFormatter }

  private func fetchImages(from: Date, until: Date) -> PHFetchResult<PHAsset> {
    let options = PHFetchOptions()
    options.predicate = NSPredicate(format: "creationDate >= %@ AND creationDate < %@", from as NSDate, until as NSDate)
    options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: true)]
    return PHAsset.fetchAssets(with: .image, options: options)
  }

  /// 범위 안 사진(스크린샷 제외, 연사는 대표만)과 날짜 → 0~11 달 번호 변환
  private func rangeAssets(_ range: DateRangeRecord) throws -> (assets: [PHAsset], monthIndex: (Date) -> Int?) {
    let cal = CalendarRules.calendar
    guard let from = Self.dayFormatter.date(from: range.from),
          let lastDay = Self.dayFormatter.date(from: range.to),
          let until = cal.date(byAdding: .day, value: 1, to: lastDay),
          from < until else {
      throw InvalidRangeException("\(range.from)~\(range.to)")
    }
    let fetched = fetchImages(from: from, until: until)
    var assets: [PHAsset] = []
    assets.reserveCapacity(fetched.count)
    fetched.enumerateObjects { asset, _, _ in
      if CalendarRules.isCandidate(asset) { assets.append(asset) }
    }
    let start = cal.dateComponents([.year, .month], from: from)
    let startIndex = (start.year ?? 0) * 12 + (start.month ?? 1)
    let monthIndex: (Date) -> Int? = { date in
      let c = cal.dateComponents([.year, .month], from: date)
      let i = (c.year ?? 0) * 12 + (c.month ?? 1) - startIndex
      return i >= 0 && i < 12 ? i : nil
    }
    return (assets, monthIndex)
  }

  /// 메타데이터만 읽어 월별 사진 수를 센다. 스크린샷은 뺀다.
  private func scan(range: DateRangeRecord, jobId: String) throws -> [String: Any] {
    let cal = CalendarRules.calendar
    guard let from = Self.dayFormatter.date(from: range.from),
          let lastDay = Self.dayFormatter.date(from: range.to),
          let until = cal.date(byAdding: .day, value: 1, to: lastDay),
          from < until else {
      throw InvalidRangeException("\(range.from)~\(range.to)")
    }
    defer { jobs.finish(jobId) }

    let assets = fetchImages(from: from, until: until)
    let start = cal.dateComponents([.year, .month], from: from)
    let startIndex = (start.year ?? 0) * 12 + (start.month ?? 1)
    var perMonth = Array(repeating: 0, count: 12)
    var total = 0
    let count = assets.count

    for i in 0..<count {
      if i % 500 == 0 {
        if jobs.isCancelled(jobId) { throw CancelledException() }
        sendEvent("onScanProgress", ["jobId": jobId, "done": i, "total": count])
      }
      let asset = assets.object(at: i)
      if !CalendarRules.isCandidate(asset) { continue }
      guard let date = asset.creationDate else { continue }
      let c = cal.dateComponents([.year, .month], from: date)
      let index = (c.year ?? 0) * 12 + (c.month ?? 1) - startIndex
      guard index >= 0 && index < 12 else { continue }
      perMonth[index] += 1
      total += 1
    }
    sendEvent("onScanProgress", ["jobId": jobId, "done": count, "total": count])
    return ["total": total, "perMonth": perMonth]
  }

  /// 한 달치 사진을 페이지 단위로 돌려준다. thumbUri는 expo-image가 읽는 ph:// 주소.
  private func list(query: ListQueryRecord) throws -> [[String: Any]] {
    let cal = CalendarRules.calendar
    guard let from = cal.date(from: DateComponents(year: query.year, month: query.month, day: 1)),
          let until = cal.date(byAdding: .month, value: 1, to: from) else {
      throw InvalidRangeException("\(query.year)-\(query.month)")
    }
    // subjectId면 그 주인공 사진만, subjectOnly면 마지막 추천에서 주인공이 나온 사진 전부.
    // 두 경우 모두 집합이 비면 빈 목록이다. 전체를 돌려주면 '주인공만 보기'가 조용히 전체 사진이 된다
    let onlyIds: Set<String>?
    if !query.subjectId.isEmpty {
      onlyIds = Ranker.subjectAssetIds(for: query.subjectId)
    } else if query.subjectOnly {
      onlyIds = Ranker.subjectAssetIds
    } else {
      onlyIds = nil
    }
    if let onlyIds, onlyIds.isEmpty { return [] }
    let assets = fetchImages(from: from, until: until)
    var result: [[String: Any]] = []
    var skipped = 0
    for i in 0..<assets.count {
      let asset = assets.object(at: i)
      if !CalendarRules.isCandidate(asset) { continue }
      if let onlyIds, !onlyIds.contains(asset.localIdentifier) { continue }
      if skipped < query.offset { skipped += 1; continue }
      if result.count >= query.limit { break }
      result.append([
        "id": asset.localIdentifier,
        "date": asset.creationDate.map { Self.dayFormatter.string(from: $0) } ?? "",
        "thumbUri": "ph://\(asset.localIdentifier)",
        "width": asset.pixelWidth,
        "height": asset.pixelHeight,
      ])
    }
    return result
  }
}
