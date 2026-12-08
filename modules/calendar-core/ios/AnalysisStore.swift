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

  /// 고르지 않은 예전 자동 후보를 지운다(썸네일 파일 포함)
  func deleteUnpinnedSubjects() {
    for s in allSubjects() where !s.pinned {
      try? FileManager.default.removeItem(atPath: s.thumbPath)
    }
    lock.lock(); defer { lock.unlock() }
    exec("DELETE FROM subjects WHERE pinned = 0")
  }

  func clear() {
    for s in allSubjects() {
      try? FileManager.default.removeItem(atPath: s.thumbPath)
    }
    lock.lock(); defer { lock.unlock() }
    exec("DELETE FROM analysis_v2")
    exec("DELETE FROM subjects")
    exec("VACUUM")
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
