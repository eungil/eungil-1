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

  struct Member {
    let assetId: String
    let vector: [Float]
    let box: [Float]
    let quality: Float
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

  static func detect(
    assets: [PHAsset],
    limit: Int,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool
  ) async throws -> [[String: Any]] {
    let sample = evenSample(assets, count: sampleSize)
    var faces: [Member] = []
    var pets: [Member] = []

    try await Batch.runChunked(
      sample,
      progress: progress,
      isCancelled: isCancelled,
      work: { (asset: PHAsset) async -> (String, Analysis)? in
        guard let a = await Analyzer.analysis(for: asset) else { return nil }
        return (asset.localIdentifier, a)
      },
      collect: { pair in
        let (id, a) = pair
        for f in a.faces where !f.print.isEmpty {
          faces.append(Member(assetId: id, vector: Vec.floats(f.print), box: f.box, quality: f.quality))
        }
        for p in a.animals where !p.print.isEmpty {
          pets.append(Member(assetId: id, vector: Vec.floats(p.print), box: p.box, quality: 0.5))
        }
      }
    )

    AnalysisStore.shared.deleteUnpinnedSubjects()
    let personLimit = min(max(1, limit), maxPeople)
    // 사람은 많이 나온 순으로 최대 personLimit명, 반려동물은 최대 maxPets마리
    let people = cluster(faces, threshold: faceThreshold)
      .filter { $0.assetIds.count >= minCount }
      .sorted { $0.assetIds.count > $1.assetIds.count }
      .prefix(personLimit)
    let animals = cluster(pets, threshold: petThreshold)
      .filter { $0.assetIds.count >= minCount }
      .sorted { $0.assetIds.count > $1.assetIds.count }
      .prefix(maxPets)

    var out: [[String: Any]] = []
    // 전체 범위에서는 표본보다 많이 나오므로 표본 비율로 사진 수를 추정한다
    let scale = Double(assets.count) / Double(max(1, sample.count))
    for (c, kind) in people.map({ ($0, "person") }) + animals.map({ ($0, "pet") }) {
      let record = await save(cluster: c, kind: kind, estimatedCount: Int((Double(c.assetIds.count) * scale).rounded()))
      out.append(json(record))
    }
    return out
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
    var record = await save(cluster: c, kind: kind, estimatedCount: members.count)
    record.pinned = true
    AnalysisStore.shared.saveSubject(record)
    return json(record)
  }

  // MARK: 저장

  /// 후보 얼굴 썸네일은 캐시 폴더에 둔다(백업 제외, 기기가 저장 공간이 모자라면 시스템이 지울 수 있다).
  /// 지워지면 썸네일이 없어지므로 JS는 thumbUri 로딩 실패를 처리해야 한다.
  static var thumbsDirectory: URL {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("CalendarCore/subjects", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  private static func save(cluster c: Cluster, kind: String, estimatedCount: Int) async -> SubjectRecord {
    let id = "subj_" + UUID().uuidString.prefix(8).lowercased()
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
      centroid: c.centroid,
      count: estimatedCount,
      thumbPath: url.path,
      pinned: false
    )
    AnalysisStore.shared.saveSubject(record)
    return record
  }

  static func json(_ s: SubjectRecord) -> [String: Any] {
    ["id": s.id, "kind": s.kind, "count": s.count, "thumbUri": URL(fileURLWithPath: s.thumbPath).absoluteString]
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
