import Foundation
@preconcurrency import Photos

/// 날짜 기준을 한 곳에 둔다.
///
/// 가정: 한해달력은 한국 달력을 인쇄한다. 달력 격자(Renderer), 공휴일(JS), 사진의 날짜와 달(Ranker,
/// CalendarCoreModule)을 모두 Asia/Seoul 기준으로 센다. 기기 시간대를 쓰면 해외 여행 중인 기기에서
/// 같은 사진이 다른 날로 잡혀 격자와 어긋난다.
/// PHAsset.creationDate는 절대 시각이라, 해외에서 찍은 사진은 한국 시간 기준 날짜가 된다.
/// JS의 'YYYY-MM-DD' 문자열(ISODate)도 같은 기준이다.
enum CalendarRules {
  static let timeZone: TimeZone = TimeZone(identifier: "Asia/Seoul") ?? TimeZone(secondsFromGMT: 9 * 3600)!

  static let calendar: Calendar = {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = timeZone
    return c
  }()

  /// 'YYYY-MM-DD' <-> Date (Asia/Seoul 자정)
  static let dayFormatter: DateFormatter = {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.timeZone = timeZone
    f.dateFormat = "yyyy-MM-dd"
    return f
  }()

  /// 달력 범위에 넣을 사진인지. 스크린샷은 뺀다. 연사는 대표 사진 한 장만 넣는다(burstIdentifier 기준).
  /// representsBurst는 사용자가 고른 대표 프레임(없으면 iOS가 정한 대표)에 true가 붙는다.
  static func isCandidate(_ asset: PHAsset) -> Bool {
    if asset.mediaSubtypes.contains(.photoScreenshot) { return false }
    if asset.burstIdentifier != nil && !asset.representsBurst { return false }
    return true
  }
}
