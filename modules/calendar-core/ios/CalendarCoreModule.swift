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
  /// 마지막 추천의 주인공 사진 전체로 거른다 (subjectId가 비었을 때만)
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
  @Field var bleedMm: Double = 3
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

// MARK: - 모듈

public class CalendarCoreModule: Module {
  private let jobs = JobRegistry()

  public func definition() -> ModuleDefinition {
    Name("CalendarCore")

    Events("onScanProgress", "onAnalyzeProgress", "onRenderProgress")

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

    AsyncFunction("cancel") { (jobId: String) in
      self.jobs.cancel(jobId)
    }

    AsyncFunction("detectSubjects") { (range: DateRangeRecord, limit: Int, jobId: String) async throws -> [[String: Any]] in
      try self.ensureAccess()
      defer { self.jobs.finish(jobId) }
      let (assets, monthIndex) = try self.rangeAssets(range)
      return try await Subjects.detect(
        assets: assets,
        monthIndex: monthIndex,
        limit: max(1, limit),
        progress: { done, total in self.sendEvent("onAnalyzeProgress", ["jobId": jobId, "done": done, "total": total]) },
        isCancelled: { self.jobs.isCancelled(jobId) }
      )
    }

    AsyncFunction("registerSubject") { (assetIds: [String]) async throws -> [String: Any] in
      try self.ensureAccess()
      return try await Subjects.register(assetIds: assetIds)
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

    AsyncFunction("clearCache") { () -> Void in
      AnalysisStore.shared.clear()
      for dir in [PhotoLoader.originalsDirectory, Renderer.previewsDirectory, Renderer.exportsDirectory] {
        try? FileManager.default.removeItem(at: dir)
      }
    }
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
    // subjectId면 그 주인공 사진만(없으면 빈 결과), subjectOnly면 마지막 추천에서 주인공이 나온 사진 전부
    let onlyIds: Set<String>?
    if !query.subjectId.isEmpty {
      onlyIds = Ranker.subjectAssetIds(for: query.subjectId)
    } else if query.subjectOnly && !Ranker.subjectAssetIds.isEmpty {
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
