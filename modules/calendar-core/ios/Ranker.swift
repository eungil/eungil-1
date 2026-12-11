import Foundation
@preconcurrency import Photos

/// 월별 추천. 기획서 '추천 알고리즘 상세'의 점수식과 주인공 유형별 규칙.
///   S = wQ·Q + wP·P + wU·U + wE·E  (기본 0.30, 0.30, 0.20, 0.20)
///   주인공이 없는 사진은 ×0.3
enum Ranker {
  static let candidatesPerMonth = 5
  /// 짧은 변이 이보다 작으면 화질 감점 (A4 사진 칸 기준 약 250dpi)
  static let minShortSide = 1800
  /// 대표 12장끼리 이보다 비슷하면 다음 후보로 넘긴다
  static let similarScene: Float = 0.08
  /// 같은 달 후보끼리 거의 같은 사진
  static let nearDuplicate: Float = 0.05

  struct Scored {
    let assetId: String
    let month: Int
    let day: String
    var score: Float
    var hasSubject: Bool
    var isGroup: Bool
    var reasons: [String]
    let tiny: Data
  }

  struct Weights {
    var q: Float, p: Float, u: Float, e: Float
  }

  static func weights(_ mode: String) -> Weights {
    // '나' 모드는 셀카보다 풍경 속 인물 사진도 고르도록 P 비중을 낮춘다
    mode == "me" ? Weights(q: 0.38, p: 0.18, u: 0.22, e: 0.22) : Weights(q: 0.30, p: 0.30, u: 0.20, e: 0.20)
  }

  /// 마지막 추천에서 주인공이 나온 사진 (listAssets subjectOnly용).
  /// 여러 작업과 JS 호출이 동시에 읽고 쓰므로 락으로 보호한다.
  private static let subjectLock = NSLock()
  private static var lastSubjectAssetIds = Set<String>()
  /// 주인공 한 명씩 본 사진 집합 (listAssets subjectId용). 키는 주인공 id.
  private static var lastSubjectMembers: [String: Set<String>] = [:]

  static var subjectAssetIds: Set<String> {
    subjectLock.lock(); defer { subjectLock.unlock() }
    return lastSubjectAssetIds
  }

  static func subjectAssetIds(for subjectId: String) -> Set<String> {
    subjectLock.lock(); defer { subjectLock.unlock() }
    return lastSubjectMembers[subjectId] ?? []
  }

  private static func setSubjectState(all: Set<String>, members: [String: Set<String>]) {
    subjectLock.lock(); defer { subjectLock.unlock() }
    lastSubjectAssetIds = all
    lastSubjectMembers = members
  }

  static func rank(
    assets: [PHAsset],
    monthIndex: (Date) -> Int?,
    subjectIds: [String],
    mode: String,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool
  ) async throws -> [[String: Any]] {
    let subjects = AnalysisStore.shared.subjects(ids: subjectIds)
    AnalysisStore.shared.pin(subjectIds)
    let personCentroids = subjects.filter { $0.kind == "person" }.map { ($0.id, $0.centroid) }
    let petCentroids = subjects.filter { $0.kind == "pet" }.map { ($0.id, $0.centroid) }
    let w = weights(mode)
    // 날짜 기준은 Asia/Seoul (CalendarRules 참고). 격자와 같은 기준이어야 한다.
    let dayFormatter = CalendarRules.dayFormatter

    // 1) 메타 필터 + 썸네일 분석 → 사진마다 E를 뺀 점수 재료
    struct Partial {
      var s: Scored
      var q: Float
      var p: Float
      var u: Float
    }
    var partials: [Partial] = []
    var dayCounts: [String: Int] = [:]
    var subjectHits = Set<String>()
    var subjectMembers: [String: Set<String>] = [:]

    // 자식 작업 결과는 Sendable이어야 해서 PHAsset 대신 번호를 주고받는다
    let work: @Sendable (Int) async -> (Int, Analysis?) = { i in
      let a = await Analyzer.analysis(for: assets[i])
      return (i, a)
    }
    // 청크 단위로 나눠 돌려 썸네일 분석이 한 번에 쌓이지 않게 한다 (30,000장 기준)
    try await Batch.runChunked(Array(assets.indices), progress: progress, isCancelled: isCancelled, work: work, collect: { pair in
      let asset = assets[pair.0]
      let analysis = pair.1
      guard let date = asset.creationDate, let month = monthIndex(date) else { return }
      let day = dayFormatter.string(from: date)
      dayCounts[day, default: 0] += 1
      guard let a = analysis else { return }

      var reasons: [String] = []

      // Q 화질
      var q: Float = a.aesthetic ?? (a.sharpness * 0.6 + a.exposure * 0.4)
      if min(asset.pixelWidth, asset.pixelHeight) < minShortSide {
        q *= 0.7
      } else if q > 0.7 {
        reasons.append("화질 좋음")
      }
      if a.utility { q *= 0.2 }

      // P 주인공
      var p: Float = 0
      var present = Set<String>()
      // 맞춘 주인공 id (사람과 반려동물). present와 달리 모드별 점수 규칙에 쓰지 않는다
      var matched = Set<String>()
      var subjectFaceArea: Float = 0
      var bestQuality: Float = 0
      let largestFace = a.faces.map { $0.box[2] * $0.box[3] }.max() ?? 0
      if mode == "pet" {
        for animal in a.animals {
          let v = Vec.floats(animal.print)
          let matchedId = petCentroids.first { Vec.distance($0.1, v) < Subjects.petThreshold }?.0
          let hit = petCentroids.isEmpty || matchedId != nil
          if hit {
            present.insert(matchedId ?? animal.label)
            if let matchedId { matched.insert(matchedId) }
            subjectFaceArea = max(subjectFaceArea, animal.box[2] * animal.box[3])
          }
        }
        p = min(1, sqrt(subjectFaceArea) * 1.6)
      } else {
        for face in a.faces {
          let area = face.box[2] * face.box[3]
          if personCentroids.isEmpty {
            // 주인공을 안 골랐으면 큰 얼굴을 주인공으로 본다
            if area >= largestFace * 0.5 {
              subjectFaceArea = max(subjectFaceArea, area)
              bestQuality = max(bestQuality, face.quality)
              present.insert("face")
            }
            continue
          }
          guard !face.print.isEmpty else { continue }
          let v = Vec.floats(face.print)
          for (id, c) in personCentroids where Vec.distance(c, v) < Subjects.faceThreshold {
            present.insert(id)
            matched.insert(id)
            subjectFaceArea = max(subjectFaceArea, area)
            bestQuality = max(bestQuality, face.quality)
          }
        }
        // 얼굴 크기 비율(넓이의 제곱근이 0.35면 만점) + 얼굴 촬영 품질
        let size = min(1, sqrt(subjectFaceArea) / 0.35)
        p = present.isEmpty ? 0 : size * 0.6 + bestQuality * 0.4
        // 혼합 선택(사람과 반려동물을 함께 고른 경우): 맞춘 반려동물도 pet 모드와 같은 식으로 P를 받고,
        // 얼굴 P와 max로 합친다(REV-1211-01, 사람과 반려동물은 같은 주인공 대우). present(함께 나온 사람 수)는 그대로.
        if !petCentroids.isEmpty {
          for animal in a.animals {
            let v = Vec.floats(animal.print)
            if let hit = petCentroids.first(where: { Vec.distance($0.1, v) < Subjects.petThreshold }) {
              matched.insert(hit.0)
              let petP = min(1, sqrt(animal.box[2] * animal.box[3]) * 1.6)
              p = max(p, petP)
            }
          }
        }
      }
      let hasSubject = !present.isEmpty || !matched.isEmpty
      let isGroup = a.faceCount >= 3 || (personCentroids.count >= 2 && present.count >= 2)

      switch mode {
      case "child":
        // 혼자 또는 크게 나온 사진 우선
        if hasSubject && (a.faceCount == 1 || subjectFaceArea >= largestFace) { p = min(1, p * 1.2) }
      case "couple":
        if present.count >= 2 { p = min(1, p * 1.5); reasons.append("함께 나온 사진") }
      case "family":
        if present.count >= 2 { p = min(1, p + 0.15 * Float(present.count - 1)) }
        if isGroup { reasons.append("단체 사진") }
      default:
        break
      }
      if hasSubject && bestQuality > 0.6 { reasons.append("주인공 얼굴 선명") }
      if hasSubject && mode == "pet" { reasons.append("반려동물이 크게 나옴") }

      // U 사용자 신호
      var u: Float = 0
      if asset.isFavorite { u = 1; reasons.insert("즐겨찾기", at: 0) }
      else if asset.hasAdjustments { u = 0.6; reasons.append("편집한 사진") }

      if hasSubject { subjectHits.insert(asset.localIdentifier) }
      for id in matched { subjectMembers[id, default: []].insert(asset.localIdentifier) }
      partials.append(Partial(
        s: Scored(
          assetId: asset.localIdentifier,
          month: month,
          day: day,
          score: 0,
          hasSubject: hasSubject,
          isGroup: isGroup,
          reasons: reasons,
          tiny: a.tiny
        ),
        q: q,
        p: p,
        u: u
      ))
    })
    setSubjectState(all: subjectHits, members: subjectMembers)

    // 2) E 이벤트: 그날 찍은 사진 수를 그 달 안에서 정규화 → 최종 점수
    var maxPerMonth: [Int: Int] = [:]
    for part in partials {
      maxPerMonth[part.s.month] = max(maxPerMonth[part.s.month] ?? 0, dayCounts[part.s.day] ?? 0)
    }
    var byMonth: [Int: [Scored]] = [:]
    let needSubject = mode == "pet" || !personCentroids.isEmpty || !petCentroids.isEmpty
    for part in partials {
      var s = part.s
      let e = Float(dayCounts[s.day] ?? 0) / Float(max(1, maxPerMonth[s.month] ?? 1))
      if e >= 0.8 && (dayCounts[s.day] ?? 0) >= 15 { s.reasons.append("여행·행사 날") }
      var score = w.q * part.q + w.p * part.p + w.u * part.u + w.e * e
      if needSubject && !s.hasSubject { score *= 0.3 }
      s.score = min(1, max(0, score))
      byMonth[s.month, default: []].append(s)
    }

    // 3) 월별 후보 5장: 같은 날·거의 같은 사진은 한 장만
    var picks: [Int: [Scored]] = [:]
    var warnings: [Int: String] = [:]
    for m in 0..<12 {
      var list = (byMonth[m] ?? []).sorted { $0.score > $1.score }
      if list.isEmpty { warnings[m] = "no-photos"; continue }
      if needSubject {
        let withSubject = list.filter { $0.hasSubject }
        if withSubject.isEmpty {
          warnings[m] = "no-subject-photos"
        } else if mode == "child" || mode == "pet" {
          // 아이·반려동물: 주인공이 나온 사진 필수
          list = withSubject + list.filter { !$0.hasSubject }
        }
      }
      var chosen: [Scored] = []
      for s in list {
        if chosen.count >= candidatesPerMonth { break }
        if chosen.contains(where: { $0.day == s.day || Analyzer.tinyDistance($0.tiny, s.tiny) < nearDuplicate }) { continue }
        chosen.append(s)
      }
      // 사진이 아주 적은 달은 같은 날 사진이라도 채운다
      for s in list where chosen.count < candidatesPerMonth && !chosen.contains(where: { $0.assetId == s.assetId }) {
        chosen.append(s)
      }
      picks[m] = chosen
    }

    // 4) 대표 12장끼리 장면이 겹치면 다음 후보로
    var reps: [Data] = []
    for m in 0..<12 {
      guard var list = picks[m], !list.isEmpty else { continue }
      if let i = list.firstIndex(where: { c in !reps.contains { Analyzer.tinyDistance($0, c.tiny) < similarScene } }), i > 0 {
        let c = list.remove(at: i)
        list.insert(c, at: 0)
        picks[m] = list
      }
      reps.append(list[0].tiny)
    }

    // 5) 가족: 1년에 단체 사진 최소 3장
    if mode == "family" {
      var groupCount = (0..<12).filter { picks[$0]?.first?.isGroup == true }.count
      let swappable = (0..<12)
        .compactMap { m -> (Int, Int, Float)? in
          guard let list = picks[m], list.first?.isGroup == false,
                let i = list.firstIndex(where: { $0.isGroup }) else { return nil }
          return (m, i, list[i].score)
        }
        .sorted { $0.2 > $1.2 }
      for (m, i, _) in swappable where groupCount < 3 {
        var list = picks[m]!
        let c = list.remove(at: i)
        list.insert(c, at: 0)
        picks[m] = list
        groupCount += 1
      }
    }

    return (0..<12).map { m in
      var item: [String: Any] = [
        "month": m + 1,
        "picks": (picks[m] ?? []).map { s in
          ["assetId": s.assetId, "score": Double((s.score * 1000).rounded() / 1000), "reasons": Array(s.reasons.prefix(3))] as [String: Any]
        },
      ]
      if let w = warnings[m] { item["warning"] = w }
      return item
    }
  }
}
