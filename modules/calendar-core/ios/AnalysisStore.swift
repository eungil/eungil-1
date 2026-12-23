import Foundation
import SQLite3

// MARK: - 분석 결과

/// 얼굴 하나. box는 사진 기준 0~1, 왼쪽 위가 원점 [x, y, w, h].
struct FaceInfo: Codable, Sendable {
  var box: [Float]
  /// Vision 얼굴 촬영 품질(0~1). 눈 감음·흔들림·가림이 반영된다
  var quality: Float
  /// 얼굴 영역 특징 벡터(L2 정규화한 Float32). 작은 얼굴은 비어 있다
  var print: Data
}

struct AnimalInfo: Codable, Sendable {
  var box: [Float]
  /// "Cat" 또는 "Dog"
  var label: String
  var print: Data
}

/// 사진 한 장의 썸네일(512px) 분석 결과. 원본 픽셀은 저장하지 않는다.
struct Analysis: Codable, Sendable {
  var faceCount: Int
  var faces: [FaceInfo]
  var animals: [AnimalInfo]
  /// 선명도 0~1 (라플라시안 분산)
  var sharpness: Float
  /// 노출 0~1 (평균 밝기가 중간일수록 높음)
  var exposure: Float
  /// iOS 18 미적 점수 0~1. 없으면 nil
  var aesthetic: Float?
  /// 문서·영수증 같은 실용 사진 (iOS 18)
  var utility: Bool
  /// 16x16 흑백 축소본. 거의 같은 사진·비슷한 구도를 거를 때 쓴다
  var tiny: Data
}

/// 등록된 주인공(자동 후보 포함)
struct SubjectRecord {
  var id: String
  var kind: String
  var centroid: [Float]
  var count: Int
  var thumbPath: String
  var pinned: Bool
}

/// JS로 넘기는 주인공 요약. 벡터는 담지 않는다. 다른 스레드(Task)로 넘기므로 Sendable이다.
struct SubjectSummary: Codable, Sendable {
  var id: String
  var kind: String
  var count: Int
  var thumbPath: String
  /// 사람을 묶은 방식(faceGroup, legacy, legacyAfterError). 찾기 결과에만 붙는다. 캐시에도 같이 저장된다
  var grouping: String? = nil
}

// MARK: - SQLite 캐시

/// 분석 캐시와 주인공 정보를 담는 모듈 전용 SQLite.
/// Application Support/CalendarCore/analysis.sqlite. 기기 밖으로 나가지 않는다.
final class AnalysisStore {
  static let shared = AnalysisStore()

  private var db: OpaquePointer?
  private let lock = NSLock()
  private let encoder: PropertyListEncoder = {
    let e = PropertyListEncoder()
    e.outputFormat = .binary
    return e
  }()
  private let decoder = PropertyListDecoder()
  /// 달력 삭제로 놓은 주인공 id. 프로세스 수명 동안만 둔다. 찾기 도중 읽어 둔 기록으로 다시 쓰이지 않게 막는다 (REV-1219-01)
  private var released = Set<String>()
  /// subject_assets를 메모리에 올린 것. nil이면 아직 안 읽었거나 지운 뒤라서 다음 읽기에 DB에서 다시 올린다. lock으로 보호한다
  private var rankCache: [String: Set<String>]?
  /// subject_assets에서 '주인공이 나온 사진 전체'를 뜻하는 키
  static let allSubjectsKey = ""
  private let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

  /// Application Support/CalendarCore. 얼굴 벡터가 들어 있어 iCloud 백업에서 뺀다.
  static var directory: URL {
    let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("CalendarCore", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    excludeFromBackup(dir)
    return dir
  }

  /// 백업(iCloud, 기기 이전)에서 제외한다. 분석 캐시는 다시 만들 수 있고, 얼굴 벡터는 백업에 남기지 않는다.
  static func excludeFromBackup(_ url: URL) {
    var u = url
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? u.setResourceValues(values)
  }

  private init() {
    open()
  }

  private func open() {
    let dbURL = Self.directory.appendingPathComponent("analysis.sqlite")
    let flags = SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE | SQLITE_OPEN_FULLMUTEX
    guard sqlite3_open_v2(dbURL.path, &db, flags, nil) == SQLITE_OK else {
      db = nil
      return
    }
    Self.excludeFromBackup(dbURL)
    exec("PRAGMA journal_mode=WAL")
    // 스키마 버전 2: 얼굴 특징 벡터 계산이 바뀌어 예전 분석과 예전 주인공 중심은 쓸 수 없다. 한 번만 버린다(주인공은 다시 고른다).
    if userVersion() < 2 {
      exec("DROP TABLE IF EXISTS analysis")
      exec("DROP TABLE IF EXISTS subjects")
      exec("PRAGMA user_version = 2")
    }
    exec("""
      CREATE TABLE IF NOT EXISTS analysis_v2 (
        asset_id TEXT PRIMARY KEY,
        modified REAL NOT NULL,
        data BLOB NOT NULL
      )
      """)
    // 기간별 후보 캐시. token은 사진 수와 최근 수정일 등 사진첩 변경 신호(CalendarRules와 Subjects 참고)
    exec("""
      CREATE TABLE IF NOT EXISTS period_cache (
        key TEXT PRIMARY KEY,
        token TEXT NOT NULL,
        data BLOB NOT NULL
      )
      """)
    exec("""
      CREATE TABLE IF NOT EXISTS subjects (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        centroid BLOB NOT NULL,
        count INTEGER NOT NULL,
        thumb TEXT NOT NULL,
        pinned INTEGER NOT NULL DEFAULT 0
      )
      """)
    // 주인공과 FaceGroupAnalyzer 갤러리 자산 집합의 대응. 재실행 때 엔티티와 주인공을 겹침으로 다시 맞춘다
    exec("""
      CREATE TABLE IF NOT EXISTS subject_gallery (
        subject_id TEXT PRIMARY KEY,
        asset_ids BLOB NOT NULL
      )
      """)
    // 마지막 추천(rankMonths)의 주인공 사진. subject_id가 "" 인 줄은 '주인공이 나온 사진 전체'다 (subj_ 접두어 id와 겹치지 않는다)
    exec("""
      CREATE TABLE IF NOT EXISTS subject_assets (
        subject_id TEXT NOT NULL,
        asset_id TEXT NOT NULL,
        PRIMARY KEY (subject_id, asset_id)
      )
      """)
    migrateThumbPaths()
  }

  /// 옛 버전은 주인공 썸네일을 Caches/CalendarCore/subjects에 뒀다. 새 폴더(Application Support)로 옮기고 경로를 고친다.
  /// 옛 파일이 이미 없으면 경로만 바꾼다. 그러면 다음 찾기에서 같은 사람이 나올 때 썸네일을 다시 만든다.
  private func migrateThumbPaths() {
    let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("CalendarCore/subjects", isDirectory: true).path
    let newDir = Subjects.thumbsDirectory.path
    for s in allSubjects() where s.thumbPath.hasPrefix(caches) {
      let name = (s.thumbPath as NSString).lastPathComponent
      let dest = newDir + "/" + name
      if FileManager.default.fileExists(atPath: s.thumbPath) {
        try? FileManager.default.removeItem(atPath: dest)
        try? FileManager.default.moveItem(atPath: s.thumbPath, toPath: dest)
      }
      lock.lock()
      var stmt: OpaquePointer?
      if sqlite3_prepare_v2(db, "UPDATE subjects SET thumb = ? WHERE id = ?", -1, &stmt, nil) == SQLITE_OK {
        sqlite3_bind_text(stmt, 1, dest, -1, transient)
        sqlite3_bind_text(stmt, 2, s.id, -1, transient)
        sqlite3_step(stmt)
      }
      sqlite3_finalize(stmt)
      lock.unlock()
    }
  }

  private func userVersion() -> Int32 {
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, "PRAGMA user_version", -1, &stmt, nil) == SQLITE_OK else { return 0 }
    defer { sqlite3_finalize(stmt) }
    return sqlite3_step(stmt) == SQLITE_ROW ? sqlite3_column_int(stmt, 0) : 0
  }

  @discardableResult
  private func exec(_ sql: String) -> Bool {
    sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK
  }

  // MARK: 분석

  /// modified가 같을 때만 돌려준다. 사진이 편집되면 다시 분석한다.
  func analysis(for id: String, modified: Double) -> Analysis? {
    lock.lock(); defer { lock.unlock() }
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, "SELECT modified, data FROM analysis_v2 WHERE asset_id = ?", -1, &stmt, nil) == SQLITE_OK else {
      return nil
    }
    defer { sqlite3_finalize(stmt) }
    sqlite3_bind_text(stmt, 1, id, -1, transient)
    guard sqlite3_step(stmt) == SQLITE_ROW else { return nil }
    guard abs(sqlite3_column_double(stmt, 0) - modified) < 0.5 else { return nil }
    guard let data = blob(stmt, 1) else { return nil }
    return try? decoder.decode(Analysis.self, from: data)
  }

  func save(_ a: Analysis, for id: String, modified: Double) {
    guard let data = try? encoder.encode(a) else { return }
    lock.lock(); defer { lock.unlock() }
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO analysis_v2 (asset_id, modified, data) VALUES (?, ?, ?)", -1, &stmt, nil) == SQLITE_OK else {
      return
    }
    defer { sqlite3_finalize(stmt) }
    sqlite3_bind_text(stmt, 1, id, -1, transient)
    sqlite3_bind_double(stmt, 2, modified)
    _ = data.withUnsafeBytes { sqlite3_bind_blob(stmt, 3, $0.baseAddress, Int32(data.count), transient) }
    sqlite3_step(stmt)
  }

  // MARK: 주인공

  func saveSubject(_ s: SubjectRecord) {
    let data = Vec.data(s.centroid)
    lock.lock(); defer { lock.unlock() }
    // 달력 삭제로 놓은 주인공은 다시 쓰지 않는다 (찾기 도중 읽은 기록이 되살리는 것을 막는다)
    if released.contains(s.id) { return }
    var stmt: OpaquePointer?
    let sql = "INSERT OR REPLACE INTO subjects (id, kind, centroid, count, thumb, pinned) VALUES (?, ?, ?, ?, ?, ?)"
    guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else { return }
    defer { sqlite3_finalize(stmt) }
    sqlite3_bind_text(stmt, 1, s.id, -1, transient)
    sqlite3_bind_text(stmt, 2, s.kind, -1, transient)
    _ = data.withUnsafeBytes { sqlite3_bind_blob(stmt, 3, $0.baseAddress, Int32(data.count), transient) }
    sqlite3_bind_int(stmt, 4, Int32(s.count))
    sqlite3_bind_text(stmt, 5, s.thumbPath, -1, transient)
    sqlite3_bind_int(stmt, 6, s.pinned ? 1 : 0)
    sqlite3_step(stmt)
  }

  func subjects(ids: [String]) -> [SubjectRecord] {
    allSubjects().filter { ids.contains($0.id) }
  }

  func allSubjects() -> [SubjectRecord] {
    lock.lock(); defer { lock.unlock() }
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, "SELECT id, kind, centroid, count, thumb, pinned FROM subjects", -1, &stmt, nil) == SQLITE_OK else {
      return []
    }
    defer { sqlite3_finalize(stmt) }
    var out: [SubjectRecord] = []
    while sqlite3_step(stmt) == SQLITE_ROW {
      guard let id = text(stmt, 0), let kind = text(stmt, 1), let c = blob(stmt, 2) else { continue }
      out.append(SubjectRecord(
        id: id,
        kind: kind,
        centroid: Vec.floats(c),
        count: Int(sqlite3_column_int(stmt, 3)),
        thumbPath: text(stmt, 4) ?? "",
        pinned: sqlite3_column_int(stmt, 5) != 0
      ))
    }
    return out
  }

  func pin(_ ids: [String]) {
    for var s in subjects(ids: ids) where !s.pinned {
      s.pinned = true
      saveSubject(s)
    }
  }

  /// 이번 찾기에서 다시 맞은(keep) 자동 후보만 남기고, 나머지 자동 후보는 지운다(썸네일 파일 포함).
  /// 고른 주인공(pinned)은 기간과 무관하게 남는다.
  func pruneUnpinnedSubjects(keep: Set<String>) {
    var removedIds: [String] = []
    defer { deleteRankSubjects(removedIds) }
    for s in allSubjects() where !s.pinned && !keep.contains(s.id) {
      removedIds.append(s.id)
      try? FileManager.default.removeItem(atPath: s.thumbPath)
      lock.lock()
      var stmt: OpaquePointer?
      if sqlite3_prepare_v2(db, "DELETE FROM subjects WHERE id = ?", -1, &stmt, nil) == SQLITE_OK {
        sqlite3_bind_text(stmt, 1, s.id, -1, transient)
        sqlite3_step(stmt)
      }
      sqlite3_finalize(stmt)
      lock.unlock()
      deleteGallery(s.id)
    }
    // 사라진 주인공을 가리키는 기간 캐시는 무효화한다
    lock.lock(); defer { lock.unlock() }
    exec("DELETE FROM period_cache")
  }

  /// 달력 삭제로 놓은 주인공인지. 찾기는 이 값을 보고 목록과 저장에서 뺀다.
  func isReleased(_ id: String) -> Bool {
    lock.lock(); defer { lock.unlock() }
    return released.contains(id)
  }

  /// 달력을 지울 때 JS가 부른다. ids는 지운 달력이 고른 주인공 중 다른 저장 달력이 쓰지 않는 것만 온다.
  /// 주인공 기록과 썸네일 파일을 지우고, 지운 id를 담은 기간 캐시 줄만 지운다(다른 기간 캐시는 남긴다).
  func release(ids: [String]) {
    let gone = Set(ids)
    guard !gone.isEmpty else { return }
    // 먼저 표시해서, 이 뒤에 도는 찾기 저장이 같은 id를 다시 쓰지 못하게 한다
    lock.lock()
    released.formUnion(gone)
    lock.unlock()
    for id in gone {
      try? FileManager.default.removeItem(atPath: Subjects.thumbsDirectory.appendingPathComponent("\(id).jpg").path)
    }
    deleteRankSubjects(Array(gone))
    for s in allSubjects() where gone.contains(s.id) {
      try? FileManager.default.removeItem(atPath: s.thumbPath)
      lock.lock()
      var delStmt: OpaquePointer?
      if sqlite3_prepare_v2(db, "DELETE FROM subjects WHERE id = ?", -1, &delStmt, nil) == SQLITE_OK {
        sqlite3_bind_text(delStmt, 1, s.id, -1, transient)
        sqlite3_step(delStmt)
      }
      sqlite3_finalize(delStmt)
      lock.unlock()
      deleteGallery(s.id)
    }
    // 기간 캐시 줄을 모아 지운 id를 담은 것만 고른다. 풀 수 없는 줄은 캐시라서 같이 지운다
    var rows: [(key: String, data: Data)] = []
    lock.lock()
    var selStmt: OpaquePointer?
    if sqlite3_prepare_v2(db, "SELECT key, data FROM period_cache", -1, &selStmt, nil) == SQLITE_OK {
      while sqlite3_step(selStmt) == SQLITE_ROW {
        if let key = text(selStmt, 0), let data = blob(selStmt, 1) { rows.append((key, data)) }
      }
    }
    sqlite3_finalize(selStmt)
    lock.unlock()
    let staleKeys = rows.filter { row in
      guard let list = try? decoder.decode([SubjectSummary].self, from: row.data) else { return true }
      return list.contains { gone.contains($0.id) }
    }.map { $0.key }
    lock.lock()
    for key in staleKeys {
      var keyStmt: OpaquePointer?
      if sqlite3_prepare_v2(db, "DELETE FROM period_cache WHERE key = ?", -1, &keyStmt, nil) == SQLITE_OK {
        sqlite3_bind_text(keyStmt, 1, key, -1, transient)
        sqlite3_step(keyStmt)
      }
      sqlite3_finalize(keyStmt)
    }
    lock.unlock()
  }

  // MARK: 주인공과 FaceGroupAnalyzer 갤러리

  /// 주인공이 가리키는 갤러리 자산 집합. 재실행 때 엔티티와 주인공을 겹침으로 맞추는 데 쓴다
  func gallery(for subjectId: String) -> Set<String>? {
    lock.lock(); defer { lock.unlock() }
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, "SELECT asset_ids FROM subject_gallery WHERE subject_id = ?", -1, &stmt, nil) == SQLITE_OK else {
      return nil
    }
    defer { sqlite3_finalize(stmt) }
    sqlite3_bind_text(stmt, 1, subjectId, -1, transient)
    guard sqlite3_step(stmt) == SQLITE_ROW, let data = blob(stmt, 0),
          let ids = try? JSONDecoder().decode([String].self, from: data) else { return nil }
    return Set(ids)
  }

  func saveGallery(id: String, assets: [String]) {
    guard let data = try? JSONEncoder().encode(assets) else { return }
    lock.lock(); defer { lock.unlock() }
    // 달력 삭제로 놓은 주인공은 다시 쓰지 않는다 (saveSubject와 같은 규칙)
    if released.contains(id) { return }
    var stmt: OpaquePointer?
    // 주인공 행이 있을 때만 쓴다. 저장이 막힌 주인공(persist 실패, 놓음)에 고아 갤러리 행이 남지 않게 한 문장으로 묶었다
    let sql = """
      INSERT OR REPLACE INTO subject_gallery (subject_id, asset_ids)
      SELECT ?, ? WHERE EXISTS (SELECT 1 FROM subjects WHERE id = ?)
      """
    guard sqlite3_prepare_v2(db, sql, -1, &stmt, nil) == SQLITE_OK else {
      return
    }
    defer { sqlite3_finalize(stmt) }
    sqlite3_bind_text(stmt, 1, id, -1, transient)
    _ = data.withUnsafeBytes { sqlite3_bind_blob(stmt, 2, $0.baseAddress, Int32(data.count), transient) }
    sqlite3_bind_text(stmt, 3, id, -1, transient)
    sqlite3_step(stmt)
  }

  /// 주인공을 지울 때 갤러리 대응 기록도 지운다. 호출하는 쪽은 lock을 잡고 있으면 안 된다
  private func deleteGallery(_ id: String) {
    lock.lock(); defer { lock.unlock() }
    var stmt: OpaquePointer?
    if sqlite3_prepare_v2(db, "DELETE FROM subject_gallery WHERE subject_id = ?", -1, &stmt, nil) == SQLITE_OK {
      sqlite3_bind_text(stmt, 1, id, -1, transient)
      sqlite3_step(stmt)
    }
    sqlite3_finalize(stmt)
  }

  // MARK: 기간별 후보 캐시

  /// 같은 기간(key)과 같은 사진첩 신호(token)일 때만 돌려준다. 주인공 id가 아직 있는지도 확인한다.
  func cachedSearch(key: String, token: String) -> [SubjectSummary]? {
    lock.lock()
    var stmt: OpaquePointer?
    let ok = sqlite3_prepare_v2(db, "SELECT token, data FROM period_cache WHERE key = ?", -1, &stmt, nil) == SQLITE_OK
    var stored: Data?
    var storedToken: String?
    if ok, sqlite3_step(stmt) == SQLITE_ROW {
      storedToken = text(stmt, 0)
      stored = blob(stmt, 1)
    }
    sqlite3_finalize(stmt)
    lock.unlock()
    guard storedToken == token, let data = stored,
          let list = try? decoder.decode([SubjectSummary].self, from: data) else { return nil }
    let existing = Set(allSubjects().map { $0.id })
    // 주인공 기록이 지워졌으면 캐시를 버리고 다시 찾는다. 썸네일 파일 유무는 보지 않는다.
    // 파일이 없으면 JS가 실루엣을 보여 주고, 다음 새 찾기에서 identify가 다시 만든다 (REV-1218-06: 그래야 매번 전체 분석을 피한다)
    guard list.allSatisfy({ existing.contains($0.id) }) else { return nil }
    // 썸네일 경로와 장수는 캐시가 아니라 지금 기록에서 읽는다(옛 버전 이전 뒤 경로가 바뀌었을 수 있다)
    let rows = Dictionary(allSubjects().map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
    return list.compactMap { s in
      guard let r = rows[s.id] else { return nil }
      return SubjectSummary(id: s.id, kind: s.kind, count: r.count, thumbPath: r.thumbPath, grouping: s.grouping)
    }
  }

  func saveSearch(key: String, token: String, list: [SubjectSummary]) {
    guard let data = try? encoder.encode(list) else { return }
    lock.lock(); defer { lock.unlock() }
    // 놓은 주인공을 담은 후보 목록은 캐시하지 않는다. 다음 찾기에서 다시 맞춘다 (REV-1219-01)
    if list.contains(where: { released.contains($0.id) }) { return }
    var stmt: OpaquePointer?
    guard sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO period_cache (key, token, data) VALUES (?, ?, ?)", -1, &stmt, nil) == SQLITE_OK else { return }
    defer { sqlite3_finalize(stmt) }
    sqlite3_bind_text(stmt, 1, key, -1, transient)
    sqlite3_bind_text(stmt, 2, token, -1, transient)
    _ = data.withUnsafeBytes { sqlite3_bind_blob(stmt, 3, $0.baseAddress, Int32(data.count), transient) }
    sqlite3_step(stmt)
  }

  /// 사용자가 캐시 지우기를 누르면 고른 주인공 썸네일까지 모두 지운다
  func clear() {
    for s in allSubjects() {
      try? FileManager.default.removeItem(atPath: s.thumbPath)
    }
    lock.lock(); defer { lock.unlock() }
    exec("DELETE FROM analysis_v2")
    exec("DELETE FROM subjects")
    exec("DELETE FROM subject_gallery")
    exec("DELETE FROM subject_assets")
    rankCache = nil
    exec("DELETE FROM period_cache")
    exec("VACUUM")
  }

  // MARK: 마지막 추천의 주인공 사진 (listAssets subjectOnly, subjectId)

  /// rankMonths가 끝나면 이번 결과로 통째로 바꾼다. 앱을 다시 켜도 subjectOnly 목록이 비지 않게 DB에 남긴다.
  func saveRankSubjects(all: Set<String>, members: [String: Set<String>]) {
    lock.lock(); defer { lock.unlock() }
    exec("BEGIN IMMEDIATE")
    exec("DELETE FROM subject_assets")
    var stmt: OpaquePointer?
    if sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO subject_assets (subject_id, asset_id) VALUES (?, ?)", -1, &stmt, nil) == SQLITE_OK {
      func put(_ subjectId: String, _ assetIds: Set<String>) {
        for assetId in assetIds {
          sqlite3_bind_text(stmt, 1, subjectId, -1, transient)
          sqlite3_bind_text(stmt, 2, assetId, -1, transient)
          sqlite3_step(stmt)
          sqlite3_reset(stmt)
        }
      }
      put(Self.allSubjectsKey, all)
      for (subjectId, assetIds) in members {
        put(subjectId, assetIds)
      }
    }
    sqlite3_finalize(stmt)
    exec("COMMIT")
    rankCache = [Self.allSubjectsKey: all].merging(members) { _, new in new }
  }

  /// 주인공 한 명이 나온 사진. 빈 id면 빈 집합이다.
  func rankSubjectAssets(for subjectId: String) -> Set<String> {
    guard !subjectId.isEmpty else { return [] }
    lock.lock(); defer { lock.unlock() }
    return loadedRankCache()[subjectId] ?? []
  }

  /// 주인공이 나온 사진 전체
  func rankAllSubjectAssets() -> Set<String> {
    lock.lock(); defer { lock.unlock() }
    return loadedRankCache()[Self.allSubjectsKey] ?? []
  }

  /// 호출하는 쪽은 lock을 잡고 있어야 한다. 캐시가 없으면 DB에서 올린다.
  private func loadedRankCache() -> [String: Set<String>] {
    if let rankCache { return rankCache }
    var loaded: [String: Set<String>] = [:]
    var stmt: OpaquePointer?
    if sqlite3_prepare_v2(db, "SELECT subject_id, asset_id FROM subject_assets", -1, &stmt, nil) == SQLITE_OK {
      while sqlite3_step(stmt) == SQLITE_ROW {
        guard let subjectId = text(stmt, 0), let assetId = text(stmt, 1) else { continue }
        loaded[subjectId, default: []].insert(assetId)
      }
    }
    sqlite3_finalize(stmt)
    rankCache = loaded
    return loaded
  }

  /// 지운 주인공의 마지막 추천 사진을 지운다. 주인공 기록을 지울 때(놓기, 자동 후보 정리) 같이 부른다. lock을 잡고 있으면 안 된다
  private func deleteRankSubjects(_ ids: [String]) {
    guard !ids.isEmpty else { return }
    lock.lock(); defer { lock.unlock() }
    var stmt: OpaquePointer?
    if sqlite3_prepare_v2(db, "DELETE FROM subject_assets WHERE subject_id = ?", -1, &stmt, nil) == SQLITE_OK {
      for id in ids {
        sqlite3_bind_text(stmt, 1, id, -1, transient)
        sqlite3_step(stmt)
        sqlite3_reset(stmt)
      }
    }
    sqlite3_finalize(stmt)
    rankCache = nil
  }

  // MARK: 도우미

  private func blob(_ stmt: OpaquePointer?, _ col: Int32) -> Data? {
    guard let ptr = sqlite3_column_blob(stmt, col) else { return nil }
    return Data(bytes: ptr, count: Int(sqlite3_column_bytes(stmt, col)))
  }

  private func text(_ stmt: OpaquePointer?, _ col: Int32) -> String? {
    guard let ptr = sqlite3_column_text(stmt, col) else { return nil }
    return String(cString: ptr)
  }
}

// MARK: - 벡터 도우미

enum Vec {
  static func data(_ v: [Float]) -> Data {
    v.withUnsafeBufferPointer { Data(buffer: $0) }
  }

  static func floats(_ d: Data) -> [Float] {
    guard !d.isEmpty else { return [] }
    return d.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
  }

  static func normalized(_ v: [Float]) -> [Float] {
    let n = sqrt(v.reduce(0) { $0 + $1 * $1 })
    return n > 0 ? v.map { $0 / n } : v
  }

  /// 정규화된 두 벡터의 코사인 거리 (0 = 같음, 2 = 반대)
  static func distance(_ a: [Float], _ b: [Float]) -> Float {
    guard a.count == b.count, !a.isEmpty else { return 2 }
    var dot: Float = 0
    for i in 0..<a.count { dot += a[i] * b[i] }
    return 1 - dot
  }

  static func mean(_ vs: [[Float]]) -> [Float] {
    guard let first = vs.first else { return [] }
    var sum = [Float](repeating: 0, count: first.count)
    for v in vs where v.count == sum.count {
      for i in 0..<v.count { sum[i] += v[i] }
    }
    return normalized(sum)
  }
}
