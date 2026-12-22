import Foundation
import CoreGraphics
import ExpoModulesCore
@preconcurrency import Photos
import UIKit

final class NoSubjectFoundException: Exception {
  override var reason: String { "No face or pet was found in the chosen photos" }
}

/// 주인공 묶기. Vision에는 '같은 사람' 판별 API가 없어 얼굴 영역 특징 벡터의 거리로 근사한다.
/// 특징 벡터는 얼굴 식별용이 아니라 일반 이미지 유사도(배경, 옷, 조명 포함)라서 거리가 부정확하다.
/// 그래서 묶기는 품질 높은 얼굴부터 하고, 한 묶음이 전체의 40%를 넘게 삼키면(허브) 그 얼굴만 더 엄격하게 다시 묶는다.
/// 임계값은 12/10 실제 사진첩 테스트에서 조정한다(기기 확인 필요).
enum Subjects {
  /// 같은 사람으로 볼 얼굴 벡터 코사인 거리
  static let faceThreshold: Float = 0.32
  /// 같은 반려동물로 볼 거리
  static let petThreshold: Float = 0.30
  /// 표본 사진 수 (detectSubjects는 범위 전체가 아니라 고르게 뽑아 빠르게 끝낸다)
  static let sampleSize = 1500
  /// 후보로 보여 줄 최소 사진 수 (표본 안에서)
  static let minCount = 3
  /// 사람 후보 최대 수. JS가 더 큰 값을 줘도 이 수까지만 만든다
  static let maxPeople = 8
  /// 반려동물 후보 최대 수
  static let maxPets = 3
  /// 허브 판정: 전체 얼굴의 이 비율을 넘고, 이 수보다 많이 묶인 묶음을 다시 묶는다
  static let hubShare = 0.4
  static let hubMinCount = 50
  /// 순도 검사를 할 최소 얼굴 수. 이보다 적으면 우연에 흔들려 섞임으로 판단하지 않는다
  static let purityMinFaces = 10
  /// 순도 검사: 묶음 얼굴을 옛 임계값(faceThreshold)으로 다시 묶었을 때 가장 큰 하위 묶음 비율이 이보다 작으면 섞인 묶음
  /// 12/23 기준 추정치다(실측 없음). 아이 얼굴은 1년 사이 퍼져 하위 묶음이 잘게 나뉠 수 있어, 이 값을 낮추는 쪽으로 보수적이다
  static let purityMinTopShare = 0.5

  struct Member {
    let assetId: String
    let vector: [Float]
    let box: [Float]
    let quality: Float
  }

  /// 찾은 사람 묶음. gallery는 FaceGroupAnalyzer가 준 전체 자산 집합이고, 지금 방식이면 nil이다
  struct PersonGroup {
    let cluster: Cluster
    let gallery: [String]?
  }

  final class Cluster {
    var members: [Member] = []
    var centroid: [Float] = []
    var assetIds = Set<String>()

    func add(_ m: Member) {
      members.append(m)
      assetIds.insert(m.assetId)
      // 이동 평균으로 중심을 갱신하고 다시 정규화
      if centroid.isEmpty {
        centroid = m.vector
      } else {
        let n = Float(members.count)
        centroid = Vec.normalized(zip(centroid, m.vector).map { $0 * (n - 1) / n + $1 / n })
      }
    }
  }

  /// 품질 높은 얼굴부터 묶는다(첫 중심이 흐린 얼굴에 끌리지 않게). 합친 뒤 작은 묶음은 가장 가까운 큰 묶음에 붙인다.
  /// 허브(전체의 40% 넘게 묶인 묶음)는 그 얼굴들만 임계값을 0.8배로 줄여 한 번 더 나눈다(최대 2단계).
  static func cluster(_ members: [Member], threshold: Float, depth: Int = 0) -> [Cluster] {
    let grouped = clusterOnce(members, threshold: threshold)
    guard depth < 2 else { return grouped }
    var out: [Cluster] = []
    for c in grouped {
      if Double(c.members.count) > hubShare * Double(members.count),
         c.members.count > hubMinCount {
        out += cluster(c.members, threshold: threshold * 0.8, depth: depth + 1)
      } else {
        out.append(c)
      }
    }
    return out
  }

  private static func clusterOnce(_ members: [Member], threshold: Float) -> [Cluster] {
    var clusters: [Cluster] = []
    for m in members.sorted(by: { $0.quality > $1.quality }) {
      var best: Cluster?
      var bestD = Float.greatestFiniteMagnitude
      for c in clusters {
        let d = Vec.distance(c.centroid, m.vector)
        if d < bestD { bestD = d; best = c }
      }
      if let best, bestD < threshold {
        best.add(m)
      } else {
        let c = Cluster()
        c.add(m)
        clusters.append(c)
      }
    }
    var merged: [Cluster] = []
    for c in clusters.sorted(by: { $0.members.count > $1.members.count }) {
      // 여러 묶음 가운데 가장 가까운 곳에 합친다(처음 맞는 곳이 아니라)
      var target: Cluster?
      var targetD = Float.greatestFiniteMagnitude
      for m in merged {
        let d = Vec.distance(m.centroid, c.centroid)
        if d < targetD { targetD = d; target = m }
      }
      if let target, targetD < threshold * 0.8 {
        c.members.forEach { target.add($0) }
      } else {
        merged.append(c)
      }
    }
    return merged
  }

  // MARK: 후보 찾기

  /// 사진첩 변경 신호. 기간 안 후보 사진 수, 가장 최근 수정일(초), 캐시 형식 버전을 묶는다.
  /// 사진이 추가·삭제·편집되면 값이 바뀌어 캐시가 무효화된다. 세부 기준은 docs 참고(상태 파일 12/18 절).
  static func searchToken(_ assets: [PHAsset]) -> String {
    let latest = assets.reduce(0.0) { max($0, PhotoLoader.modified($1)) }
    // v2: 사람 묶기 방식(FaceGroupAnalyzer)이 들어와 옛 v1 캐시를 쓰지 않는다. 업데이트한 기기가 옛 결과를 계속 보지 않게 한다 (빌드 14, P1)
    // v3: 순도 검사(섞인 묶음 제외)가 들어와 v2 캐시에 섞인 묶음이 남지 않게 한다 (12/23)
    return "v3|\(assets.count)|\(Int(latest))"
  }

  /// 같은 기간(key)을 다시 찾으면 캐시를, 아니면 새로 찾는다.
  /// 새로 찾을 때 저장된 주인공(고른 것과 자동 후보)과 얼굴·동물 벡터로 맞춰 id를 재사용한다.
  /// keep은 이 프로젝트가 고른 주인공 id다. 이번 찾기에 안 맞아도 keep에 있는 고른 주인공은 결과 끝에 붙인다(QA-056).
  /// 캐시에는 이번 찾기에 맞은 것만 넣고, 붙이는 것은 매번 새로 계산한다(keep이 달라도 캐시가 맞도록).
  static func detect(
    assets: [PHAsset],
    monthIndex: (Date) -> Int?,
    limit: Int,
    key: String,
    keep: [String],
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool
  ) async throws -> [SubjectSummary] {
    let token = searchToken(assets)
    if let cached = AnalysisStore.shared.cachedSearch(key: key, token: token) {
      let cachedIds = Set(cached.map { $0.id })
      let rest = AnalysisStore.shared.allSubjects().filter { !cachedIds.contains($0.id) }
      return cached + leftovers(rest, keep: keep)
    }

    let plan = stratifiedSample(assets, monthIndex: monthIndex, total: sampleSize)
    let sample = plan.assets
    var faces: [Member] = []
    var pets: [Member] = []
    // FaceGroupAnalyzer 결과의 얼굴 상자를 Vision 얼굴과 맞출 때 쓴다
    var assetFaces: [String: [FaceInfo]] = [:]
    // 진행률 구간: 분석(표본 수) 다음에 FaceGroupAnalyzer 구간(표본 수의 절반)을 둔다. 분석기를 못 쓰면 구간은 0이다
    let fgSpan = FaceGroups.isAvailable ? max(1, sample.count / 2) : 0
    let analysisTotal = sample.count + fgSpan

    try await Batch.runChunked(
      sample,
      progress: { done, _ in progress(done, analysisTotal) },
      isCancelled: isCancelled,
      work: { (asset: PHAsset) async -> (String, Analysis)? in
        guard let a = await Analyzer.analysis(for: asset) else { return nil }
        return (asset.localIdentifier, a)
      },
      collect: { pair in
        let (id, a) = pair
        assetFaces[id] = a.faces
        for f in a.faces where !f.print.isEmpty {
          faces.append(Member(assetId: id, vector: Vec.floats(f.print), box: f.box, quality: f.quality))
        }
        for p in a.animals where !p.print.isEmpty {
          pets.append(Member(assetId: id, vector: Vec.floats(p.print), box: p.box, quality: 0.5))
        }
      }
    )

    let personLimit = min(max(1, limit), maxPeople)
    // 사람은 iOS 27 FaceGroupAnalyzer로 묶는다. 쓸 수 없거나 실패하면 지금 방식으로 묶는다
    // 두 경로 모두 사람 묶음 후보 전부를 많이 나온 순으로 돌려주고, 순도 검사 뒤에 personLimit명까지 자른다
    let fg = try await groupPeopleWithFaceGroups(
      sample: sample,
      assetFaces: assetFaces,
      isCancelled: isCancelled,
      report: { fraction in
        progress(sample.count + Int(Double(fgSpan) * fraction), analysisTotal)
      }
    )
    let allPeople: [PersonGroup] = fg.groups ?? cluster(faces, threshold: faceThreshold)
      .filter { $0.assetIds.count >= minCount }
      .sorted { $0.assetIds.count > $1.assetIds.count }
      .map { PersonGroup(cluster: $0, gallery: nil) }
    // 반려동물은 최대 maxPets마리 (순도 검사 대상 아님)
    let animals = cluster(pets, threshold: petThreshold)
      .filter { $0.assetIds.count >= minCount }
      .sorted { $0.assetIds.count > $1.assetIds.count }
      .prefix(maxPets)

    // 저장된 주인공과 맞춰 id를 재사용한다. 고른 주인공(pinned)은 기간과 무관하게 후보 대상이다.
    // pool은 아직 안 맞은 저장분이다. 맞은 것은 pool에서 빼서 한 주인공이 두 묶음에 붙지 않게 한다.
    // 달력 삭제로 놓은 주인공은 저장분 후보에서 뺀다 (REV-1219-01)
    var pool = AnalysisStore.shared.allSubjects().filter { !AnalysisStore.shared.isReleased($0.id) }
    // 순도 검사: 여러 사람이 섞인 묶음은 후보에서 뺀다. 고정 주인공과 맞는 묶음은 섞여 보여도 빼지 않는다
    let people: [PersonGroup] = Array(allPeople
      .filter { !isMixed($0.cluster) || matchesPinned($0, pool: pool) }
      .prefix(personLimit))
    var out: [SubjectSummary] = []
    // 표본은 달마다 뽑아 사진 수가 다르므로, 사진 한 장의 가중치(그 달 사진 수 ÷ 그 달 표본 수)를 더해 추정한다
    for g in people {
      let c = g.cluster
      let estimated = Int(c.assetIds.reduce(0.0) { $0 + (plan.weight[$1] ?? 1) }.rounded())
      // 갤러리 겹침으로 저장된 주인공을 먼저 맞추고, 못 맞추면 얼굴 중심 거리로 맞춘다(옛 주인공 이어받기)
      var matched: SubjectRecord?
      if let gallery = g.gallery {
        matched = takeGalleryMatch(gallery, pool: &pool)
      }
      let summary: SubjectSummary
      if let record = matched {
        summary = await adopt(record, cluster: c, kind: "person", count: estimated)
      } else {
        summary = await identify(cluster: c, kind: "person", count: estimated, threshold: faceThreshold, pool: &pool)
      }
      if let gallery = g.gallery {
        AnalysisStore.shared.saveGallery(id: summary.id, assets: gallery)
      }
      out.append(summary)
    }
    for c in animals {
      let estimated = Int(c.assetIds.reduce(0.0) { $0 + (plan.weight[$1] ?? 1) }.rounded())
      out.append(await identify(cluster: c, kind: "pet", count: estimated, threshold: petThreshold, pool: &pool))
    }
    // 묶는 방식 표시를 이번 결과에 붙인다. 캐시에도 같이 저장된다
    out = out.map { withGrouping($0, fg.grouping) }
    // 이번 찾기에 맞은 자동 후보와 고른 주인공만 남기고, 나머지 자동 후보는 지운다.
    // 시간 초과나 오류로 옛 경로가 된 찾기는 지우지 않는다. 기다리던 분석 결과가 곧 맞을 수 있다 (QA-083)
    if fg.grouping != "legacyAfterError" {
      AnalysisStore.shared.pruneUnpinnedSubjects(keep: Set(out.map { $0.id }))
    }
    // 시간 초과로 옛 경로가 된 결과는 캐시하지 않는다. 다음 찾기는 분석기 결과를 다시 받는다 (12/23)
    if fg.grouping != "legacyAfterError" {
      AnalysisStore.shared.saveSearch(key: key, token: token, list: out)
    }
    // 찾는 도중에 놓인 주인공이 섞였으면 돌려주지 않는다
    return (out + leftovers(pool, keep: keep).map { withGrouping($0, fg.grouping) })
      .filter { !AnalysisStore.shared.isReleased($0.id) }
  }

  /// 이번 찾기에 안 맞은 고른 주인공 중 이 프로젝트가 쓰는 것(keep)만 돌려준다. 다른 달력의 주인공은 섞지 않는다.
  /// 썸네일 파일이 없어도 뺀다. 그러면 목록에는 남고 JS(Thumb)가 실루엣을 보여 준다 (REV-1218-02, Gilbert 결정).
  private static func leftovers(_ pool: [SubjectRecord], keep: [String]) -> [SubjectSummary] {
    let ids = Set(keep)
    return pool
      .filter { $0.pinned && ids.contains($0.id) }
      .map { SubjectSummary(id: $0.id, kind: $0.kind, count: $0.count, thumbPath: $0.thumbPath) }
  }

  /// 찾은 묶음을 저장된 주인공과 맞춘다. 같은 종류 가운데 중심 거리가 threshold 미만이고 아직 안 쓴 것 중 가장 가까운 것의 id를 쓴다.
  /// 맞으면 고른 주인공의 중심과 썸네일은 그대로 두고(고른 시점 기준 유지), 자동 후보는 새 중심으로 갱신한다.
  /// 썸네일 파일이 지워졌으면 다시 만든다.
  private static func identify(
    cluster c: Cluster,
    kind: String,
    count: Int,
    threshold: Float,
    pool: inout [SubjectRecord]
  ) async -> SubjectSummary {
    var best: Int?
    var bestD = threshold
    for (i, s) in pool.enumerated() where s.kind == kind {
      let d = Vec.distance(s.centroid, c.centroid)
      if d < bestD { bestD = d; best = i }
    }
    // 맞는 저장분이 없으면 새 id다. 같은 묶음끼리는 다시 맞추지 않으므로 pool에 넣지 않는다
    guard let i = best else {
      return await persist(cluster: c, id: newId(), kind: kind, count: count, pinned: false)
    }
    // 맞은 것은 pool에서 빼서 다른 묶음이 같은 id를 받지 않게 한다
    return await adopt(pool.remove(at: i), cluster: c, kind: kind, count: count)
  }

  /// 맞은 저장분을 이번 묶음으로 갱신한다. 고른 주인공의 중심과 썸네일은 그대로 두고, 자동 후보만 새 중심으로 바꾼다.
  private static func adopt(_ record: SubjectRecord, cluster c: Cluster, kind: String, count: Int) async -> SubjectSummary {
    var s = record
    let fileOK = FileManager.default.fileExists(atPath: s.thumbPath)
    if !s.pinned {
      s.centroid = c.centroid
      s.count = count
    }
    if !fileOK {
      // 썸네일이 지워졌으면 이번 묶음의 얼굴로 다시 만든다
      let re = await persist(cluster: c, id: s.id, kind: kind, count: count, pinned: s.pinned, keepCentroid: s.centroid)
      s.thumbPath = re.thumbPath
      s.count = re.count
    } else {
      AnalysisStore.shared.saveSubject(s)
    }
    return SubjectSummary(id: s.id, kind: kind, count: s.count, thumbPath: s.thumbPath)
  }

  /// 찾은 사람 묶음의 갤러리 자산 집합을 저장된 사람 주인공과 비교해 가장 많이 겹치는 것을 고른다.
  /// Jaccard 0.5 이상이면 맞은 것으로 보고 pool에서 뺀다(한 주인공이 두 묶음에 붙지 않게).
  private static func takeGalleryMatch(_ gallery: [String], pool: inout [SubjectRecord]) -> SubjectRecord? {
    let target = Set(gallery)
    guard !target.isEmpty else { return nil }
    var best: Int?
    var bestJ: Float = galleryMatchMin
    for (i, s) in pool.enumerated() where s.kind == "person" {
      guard let saved = AnalysisStore.shared.gallery(for: s.id), !saved.isEmpty else { continue }
      let inter = Float(saved.intersection(target).count)
      let union = Float(saved.union(target).count)
      let j = inter / union
      if j >= bestJ {
        bestJ = j
        best = i
      }
    }
    guard let i = best else { return nil }
    return pool.remove(at: i)
  }

  /// 갤러리 겹침으로 주인공을 맞추는 최소 Jaccard 값
  static let galleryMatchMin: Float = 0.5
  /// Vision 얼굴 상자와 FaceGroupAnalyzer 얼굴 상자를 같은 얼굴로 볼 최소 IoU
  static let faceMatchIoU: Float = 0.3

  /// 두 상자의 겹침 비율(IoU). a는 왼쪽 위 원점 [x, y, w, h], b는 같은 기준의 CGRect다.
  static func iou(_ a: [Float], _ b: CGRect) -> Float {
    let ra = CGRect(x: CGFloat(a[0]), y: CGFloat(a[1]), width: CGFloat(a[2]), height: CGFloat(a[3]))
    let inter = ra.intersection(b)
    guard !inter.isNull, inter.width > 0, inter.height > 0 else { return 0 }
    let i = inter.width * inter.height
    let u = ra.width * ra.height + b.width * b.height - i
    return u > 0 ? Float(i / u) : 0
  }

  /// 순도 검사: 묶음 얼굴을 옛 임계값(faceThreshold)으로 다시 묶어 가장 큰 하위 묶음 비율을 본다.
  /// 비율이 purityMinTopShare보다 작으면 여러 사람이 섞인 묶음이다. 얼굴이 purityMinFaces개 미만이면 판단하지 않는다.
  /// 대표 벡터(중심)가 섞인 묶음은 평균이라 여러 사람 사이에 놓여, 찾기 때 엉뚱한 사진까지 주인공으로 잡는다.
  static func isMixed(_ c: Cluster) -> Bool {
    let n = c.members.count
    guard n >= purityMinFaces else { return false }
    let top = clusterOnce(c.members, threshold: faceThreshold).map { $0.members.count }.max() ?? n
    return Double(top) / Double(n) < purityMinTopShare
  }

  /// 고정(pinned) 사람 주인공과 맞는 묶음인지. 갤러리 Jaccard 기준(galleryMatchMin)이나 중심 거리(faceThreshold)로 본다.
  private static func matchesPinned(_ g: PersonGroup, pool: [SubjectRecord]) -> Bool {
    let pinned = pool.filter { $0.kind == "person" && $0.pinned }
    guard !pinned.isEmpty else { return false }
    if let gallery = g.gallery, !gallery.isEmpty {
      let target = Set(gallery)
      for s in pinned {
        guard let saved = AnalysisStore.shared.gallery(for: s.id), !saved.isEmpty else { continue }
        let j = Float(saved.intersection(target).count) / Float(saved.union(target).count)
        if j >= galleryMatchMin { return true }
      }
    }
    return pinned.contains { Vec.distance($0.centroid, g.cluster.centroid) < faceThreshold }
  }

  /// iOS 27 FaceGroupAnalyzer로 찾기 표본의 사람을 묶는다. 쓸 수 없거나 실패하면 nil이고, 호출한 쪽이 지금 방식으로 묶는다.
  /// 묶음은 자르지 않고 사람 수가 많은 순으로 모두 돌려준다(순도 검사 뒤에 자른다).
  /// 썸네일 JPEG는 임시 폴더에 다 쓴 뒤 넘기고 끝나면 지운다. 묶음 구성원은 FaceGroupAnalyzer가 정하고,
  /// 대표 벡터(중심)는 그 묶음 얼굴들의 Vision 특징 벡터로 지금과 같이 만든다.
  private static func groupPeopleWithFaceGroups(
    sample: [PHAsset],
    assetFaces: [String: [FaceInfo]],
    isCancelled: () -> Bool,
    report: (Double) -> Void
  ) async throws -> PeopleGrouping {
    guard FaceGroups.isAvailable else { return PeopleGrouping(groups: nil, grouping: "legacy") }
    // 썸네일 확인 전: 같은 표본의 작업이 돌고 있으면 썸네일을 다시 만들지 않고 그 작업에 합류한다 (QA-079)
    let wanted = sample.map { $0.localIdentifier }
    let job: FaceGroups.Job
    if let running = FaceGroups.runningJob(wanted: wanted) {
      job = running
    } else {
      // 이미 넣은 자산은 파일 기록으로, 큐에 있는 자산은 진행 중 작업으로 안다. 둘 다 썸네일을 만들지 않는다
      let known = FaceGroups.knownSnapshot()
      let queued = FaceGroups.queuedAssetIds()
      let fresh = sample.filter {
        !known.contains($0.localIdentifier) && !queued.contains($0.localIdentifier)
      }

      let dir = FileManager.default.temporaryDirectory
        .appendingPathComponent("fgin-\(UUID().uuidString)", isDirectory: true)
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      // 작업 폴더는 FaceGroupAnalyzer가 파일을 다 읽은 뒤에만 지운다. 시간 초과로 버려도 백그라운드 작업이 끝날 때까지 남긴다 (P1)
      var handedOff = false
      defer { if !handedOff { try? FileManager.default.removeItem(at: dir) } }

      var inputs: [FaceGroups.Input] = []
      try await Batch.runChunked(
        fresh,
        progress: { done, total in report(0.3 * Double(done) / Double(max(total, 1))) },
        isCancelled: isCancelled,
        work: { (asset: PHAsset) async -> FaceGroups.Input? in
          guard let image = await PhotoLoader.image(asset, side: Analyzer.thumbSide, network: false),
                let data = UIImage(cgImage: image).jpegData(compressionQuality: 0.9) else { return nil }
          let url = dir.appendingPathComponent(UUID().uuidString + ".jpg")
          // 원자적 쓰기: 다 쓰기 전에는 파일이 나타나지 않는다. 잘린 파일은 얼굴 0개로 조용히 나온다(포럼 840870)
          guard (try? data.write(to: url, options: .atomic)) != nil else { return nil }
          return FaceGroups.Input(assetId: asset.localIdentifier, url: url)
        },
        collect: { inputs.append($0) }
      )

      // 시간 제한은 새 자산 수로 정한다. 넘으면 기다리기만 그만두고 옛 경로로 간다.
      // 분석 작업은 계속 돌아 넣은 자산이 남고, 작업 폴더는 작업이 끝날 때 지운다 (기록은 FaceGroups가 맡는다)
      // 썸네일을 못 쓴 자산은 분석기에 없으므로 결과 조회 대상에서 빠진다. 대상은 표본 전체
      guard let started = FaceGroups.startGroup(inputs: inputs, wanted: wanted, cleanup: dir) else {
        return PeopleGrouping(groups: nil, grouping: "legacyAfterError")
      }
      // 그사이 같은 표본의 작업이 생겼으면 합류하고, 이 폴더는 defer에서 지운다
      handedOff = !started.joined
      job = started.job
    }
    let budget = FaceGroups.budgetSeconds(freshCount: job.freshCount)
    let waited = await FaceGroups.waitFor(job.task, seconds: budget, isCancelled: isCancelled) { elapsed in
      // 기다리는 동안 진행률을 시간 기준으로 올린다. 99%까지만 올리고, 끝나면 100%로 맞춘다 (QA-076)
      report(0.3 + 0.7 * min(0.99, elapsed))
    }
    let grouped: FaceGroups.Output
    switch waited {
    case .finished(let out?): grouped = out
    case .cancelled: throw CancelledException()
    default: return PeopleGrouping(groups: nil, grouping: "legacyAfterError")
    }
    report(1.0)

    var byEntity: [String: Cluster] = [:]
    for f in grouped.faces {
      guard let entity = f.entityId else { continue }
      let c = byEntity[entity] ?? Cluster()
      byEntity[entity] = c
      c.assetIds.insert(f.assetId)
      // 얼굴 상자가 가장 많이 겹치는 Vision 얼굴의 특징 벡터와 품질을 쓴다
      guard let ours = assetFaces[f.assetId],
            let best = ours.max(by: { iou($0.box, f.bounds) < iou($1.box, f.bounds) }),
            iou(best.box, f.bounds) >= faceMatchIoU,
            !best.print.isEmpty else { continue }
      c.add(Member(assetId: f.assetId, vector: Vec.floats(best.print), box: best.box, quality: best.quality))
    }

    let groups = byEntity
      .filter { $0.value.assetIds.count >= minCount && !$0.value.centroid.isEmpty }
      .sorted { $0.value.assetIds.count > $1.value.assetIds.count }
      .map { PersonGroup(cluster: $0.value, gallery: grouped.entityAssets[$0.key] ?? []) }
    // 사람이 하나도 안 남으면 지금 방식으로 묶는다(조용히 0명이 되지 않게)
    if groups.isEmpty { return PeopleGrouping(groups: nil, grouping: "legacy") }
    return PeopleGrouping(groups: groups, grouping: "faceGroup")
  }

  /// 사람 묶기 결과와 그 방식 표시 값. 표시 값은 JS의 grouping 필드가 된다
  /// faceGroup: FaceGroupAnalyzer로 묶음. legacy: 지금 방식(못 쓰거나 결과가 없음). legacyAfterError: FaceGroupAnalyzer 실패나 시간 초과 뒤 지금 방식
  struct PeopleGrouping {
    let groups: [PersonGroup]?
    let grouping: String
  }

  private static func withGrouping(_ s: SubjectSummary, _ grouping: String) -> SubjectSummary {
    var t = s
    t.grouping = grouping
    return t
  }

  static func newId() -> String {
    "subj_" + UUID().uuidString.prefix(8).lowercased()
  }

  /// 범위를 월별로 나눠 달마다 같은 수(total ÷ 달 수)로 뽑는다. 사진이 모자란 달의 몫은 남은 달에 나눠 준다(물 채우기).
  /// 합은 min(total, 전체 사진 수)를 넘지 않는다. weight는 표본 한 장이 대표하는 사진 수(달별 사진 수 ÷ 달별 표본 수).
  static func stratifiedSample(
    _ assets: [PHAsset],
    monthIndex: (Date) -> Int?,
    total: Int
  ) -> (assets: [PHAsset], weight: [String: Double]) {
    var buckets = Array(repeating: [PHAsset](), count: 12)
    for asset in assets {
      guard let date = asset.creationDate, let m = monthIndex(date) else { continue }
      buckets[m].append(asset)
    }
    let counts = buckets.map { $0.count }
    var remaining = min(total, counts.reduce(0, +))

    // 사진 적은 달부터 몫을 확정한다. 몫이 달의 사진 수보다 크면 그 달은 전부 쓰고 남은 몫을 넘긴다.
    var alloc = Array(repeating: 0, count: 12)
    let months = (0..<12).filter { counts[$0] > 0 }.sorted { counts[$0] < counts[$1] }
    var i = 0
    while i < months.count {
      let share = remaining / (months.count - i)
      let m = months[i]
      guard counts[m] <= share else { break }
      alloc[m] = counts[m]
      remaining -= counts[m]
      i += 1
    }
    // 나머지 달은 같은 몫(남은 수를 나눈 값, 나머지는 앞 달부터 한 장씩 더)
    let rest = months[i...]
    if !rest.isEmpty {
      let base = remaining / rest.count
      let extra = remaining % rest.count
      for (j, m) in rest.enumerated() { alloc[m] = base + (j < extra ? 1 : 0) }
    }

    var sample: [PHAsset] = []
    var weight: [String: Double] = [:]
    for m in 0..<12 where alloc[m] > 0 {
      let w = Double(counts[m]) / Double(alloc[m])
      for asset in evenSample(buckets[m], count: alloc[m]) {
        sample.append(asset)
        weight[asset.localIdentifier] = w
      }
    }
    return (sample, weight)
  }

  /// 사용자가 고른 사진 3~5장에서 가장 큰 얼굴(없으면 동물)로 주인공을 만든다
  static func register(assetIds: [String]) async throws -> [String: Any] {
    let assets = PHAsset.fetchAssets(withLocalIdentifiers: assetIds, options: nil)
    var faces: [Member] = []
    var pets: [Member] = []
    for i in 0..<assets.count {
      let asset = assets.object(at: i)
      guard let a = await Analyzer.analysis(for: asset) else { continue }
      if let f = a.faces.first(where: { !$0.print.isEmpty }) {
        faces.append(Member(assetId: asset.localIdentifier, vector: Vec.floats(f.print), box: f.box, quality: f.quality))
      } else if let p = a.animals.first(where: { !$0.print.isEmpty }) {
        pets.append(Member(assetId: asset.localIdentifier, vector: Vec.floats(p.print), box: p.box, quality: 0.5))
      }
    }
    let (members, kind) = faces.count >= pets.count ? (faces, "person") : (pets, "pet")
    guard !members.isEmpty else { throw NoSubjectFoundException() }
    let c = Cluster()
    members.forEach { c.add($0) }
    c.centroid = Vec.mean(members.map { $0.vector })
    // 이미 저장된 같은 사람(자동 후보 포함)과 맞으면 그 id를 고르고 고정한다. 같은 사람이 두 번 생기지 않게 한다
    let threshold = kind == "person" ? faceThreshold : petThreshold
    let existing = AnalysisStore.shared.allSubjects()
      .filter { $0.kind == kind }
      .map { ($0, Vec.distance($0.centroid, c.centroid)) }
      .filter { $0.1 < threshold }
      .min { $0.1 < $1.1 }?.0
    if var s = existing {
      s.pinned = true
      AnalysisStore.shared.saveSubject(s)
      return json(SubjectSummary(id: s.id, kind: s.kind, count: s.count, thumbPath: s.thumbPath))
    }
    let summary = await persist(cluster: c, id: newId(), kind: kind, count: members.count, pinned: true)
    return json(summary)
  }

  // MARK: 저장

  /// 주인공 썸네일은 Application Support에 둔다. 캐시 폴더와 달리 시스템이 저장 공간 부족으로 지우지 않는다.
  /// 백업에서는 뺀다(얼굴 데이터와 같은 취급, AnalysisStore.directory 참고). 기기 간 이전 뒤에는 썸네일이 없으므로 다시 만든다.
  static var thumbsDirectory: URL {
    let dir = AnalysisStore.directory.appendingPathComponent("subjects", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    AnalysisStore.excludeFromBackup(dir)
    return dir
  }

  /// 묶음을 주인공으로 저장하고 썸네일을 만든다. keepCentroid가 있으면 중심은 그 값을 쓴다(고른 주인공).
  private static func persist(
    cluster c: Cluster,
    id: String,
    kind: String,
    count: Int,
    pinned: Bool,
    keepCentroid: [Float]? = nil
  ) async -> SubjectSummary {
    let url = thumbsDirectory.appendingPathComponent("\(id).jpg")
    // 얼굴이 크고 잘 나온 사진으로 카드 썸네일을 만든다. iCloud 원본만 있거나 실패하면 다음 후보로 넘어간다
    let candidates = c.members.sorted { $0.quality * $0.box[2] > $1.quality * $1.box[2] }.prefix(3)
    for best in candidates {
      guard let asset = PhotoLoader.asset(best.assetId),
            let image = await PhotoLoader.image(asset, side: 768, network: false),
            let face = cropSquare(image, box: best.box),
            let data = UIImage(cgImage: face).jpegData(compressionQuality: 0.85) else { continue }
      try? data.write(to: url, options: .atomic)
      break
    }
    let record = SubjectRecord(
      id: id,
      kind: kind,
      centroid: keepCentroid ?? c.centroid,
      count: count,
      thumbPath: url.path,
      pinned: pinned
    )
    AnalysisStore.shared.saveSubject(record)
    // 저장이 막혔으면(달력 삭제로 놓은 id) 방금 쓴 썸네일도 지운다 (REV-1219-01)
    if AnalysisStore.shared.isReleased(id) { try? FileManager.default.removeItem(at: url) }
    return SubjectSummary(id: id, kind: kind, count: count, thumbPath: url.path)
  }

  static func json(_ s: SubjectSummary) -> [String: Any] {
    var out: [String: Any] = ["id": s.id, "kind": s.kind, "count": s.count, "thumbUri": URL(fileURLWithPath: s.thumbPath).absoluteString]
    // 선택 필드. 값이 있을 때만 넣는다(faceGroup, legacy, legacyAfterError)
    if let g = s.grouping { out["grouping"] = g }
    return out
  }

  /// 얼굴 둘레를 넉넉히 포함한 정사각형
  static func cropSquare(_ image: CGImage, box: [Float]) -> CGImage? {
    let w = CGFloat(image.width), h = CGFloat(image.height)
    let cx = CGFloat(box[0] + box[2] / 2) * w
    let cy = CGFloat(box[1] + box[3] / 2) * h
    let side = min(max(CGFloat(box[2]) * w, CGFloat(box[3]) * h) * 1.8, min(w, h))
    var rect = CGRect(x: cx - side / 2, y: cy - side / 2, width: side, height: side)
    rect.origin.x = min(max(0, rect.origin.x), w - side)
    rect.origin.y = min(max(0, rect.origin.y), h - side)
    return image.cropping(to: rect.integral)
  }

  static func evenSample<T>(_ items: [T], count: Int) -> [T] {
    guard items.count > count else { return items }
    let step = Double(items.count) / Double(count)
    return (0..<count).map { items[Int(Double($0) * step)] }
  }
}

// MARK: - 병렬 처리

enum Batch {
  /// items를 chunk개씩 잘라 run을 차례로 돌린다. 진행률은 전체 기준으로 보고한다.
  static func runChunked<Item, Result: Sendable>(
    _ items: [Item],
    chunk: Int = 300,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool,
    work: @escaping @Sendable (Item) async -> Result?,
    collect: (Result) -> Void
  ) async throws {
    let total = items.count
    var start = 0
    while start < total {
      let end = min(start + chunk, total)
      let base = start
      try await run(
        Array(items[start..<end]),
        progress: { done, _ in progress(base + done, total) },
        isCancelled: isCancelled,
        work: work,
        collect: collect
      )
      start = end
    }
    if total == 0 { progress(0, 0) }
  }

  /// 동시에 width개씩 처리하고, 결과는 호출한 쪽에서 하나씩 모은다(메모리에 썸네일을 쌓지 않음).
  static func run<Item, Result: Sendable>(
    _ items: [Item],
    width: Int = 4,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool,
    work: @escaping @Sendable (Item) async -> Result?,
    collect: (Result) -> Void
  ) async throws {
    let total = items.count
    var next = 0
    var done = 0
    progress(0, total)
    try await withThrowingTaskGroup(of: Result?.self) { group in
      while next < min(width, total) {
        let item = items[next]
        group.addTask { await work(item) }
        next += 1
      }
      while let r = try await group.next() {
        if let r { collect(r) }
        done += 1
        if done % 20 == 0 || done == total { progress(done, total) }
        if isCancelled() {
          group.cancelAll()
          throw CancelledException()
        }
        if next < total {
          let item = items[next]
          group.addTask { await work(item) }
          next += 1
        }
      }
    }
  }
}
