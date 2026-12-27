import Foundation
import CoreGraphics
import ExpoModulesCore
@preconcurrency import Photos
import UIKit
import CoreText

final class OutOfMemoryException: Exception {
  override var reason: String { "OUT_OF_MEMORY: not enough memory to render the page" }
}

/// 사진 파일을 이미지로 풀지 못했다(파일 손상, 지원하지 않는 형식). 메모리 부족과는 별개다.
final class ImageDecodeFailedException: GenericException<String> {
  override var reason: String { "IMAGE_DECODE_FAILED: could not decode the photo for \(param)" }
}

final class InvalidProjectException: GenericException<String> {
  override var reason: String { "Invalid project JSON: \(param)" }
}

/// 글꼴 파일이 앱에 없다. 시스템 글꼴로 조용히 바꾸지 않고 멈춘다(templates.md 13절 6항).
/// 오류 코드는 4개로 통일하는 규칙이라 reason 앞머리에만 FONT_MISSING을 붙인다.
final class FontMissingException: GenericException<String> {
  override var reason: String { "FONT_MISSING: font '\(param)' is not bundled in the app" }
}

// MARK: - JS에서 넘어오는 프로젝트 (src/lib/render.ts renderPayload)

struct RenderProject: Decodable {
  struct Subject: Decodable { var name: String? }
  struct Page: Decodable {
    var preset: String
    var widthMm: Double
    var heightMm: Double
    var bleedMm: Double
    var safeMm: Double
    var photoWidthMm: Double
    var photoHeightMm: Double
  }
  struct Photo: Decodable {
    var assetId: String?
    var crop: [Double]
  }
  struct Month: Decodable {
    var month: Int
    var assetId: String?
    var crop: [Double]
    var memo: String?
  }
  struct DayLabel: Decodable {
    var date: String
    var label: String
  }

  var title: String?
  var subject: Subject?
  var calendarYear: Int
  var weekStart: String?
  var template: String?
  var font: String?
  var page: Page
  var cover: Photo
  var months: [Month]
  var events: [DayLabel]?
  var holidays: [DayLabel]?

  static func decode(_ json: String) throws -> RenderProject {
    do {
      return try JSONDecoder().decode(RenderProject.self, from: Data(json.utf8))
    } catch {
      throw InvalidProjectException(String(describing: error))
    }
  }

  /// 0 = 표지, 1~12 = 달, 13 = 뒷표지(사진 없음)
  func photo(at index: Int) -> (assetId: String?, crop: [Double]) {
    if index == 0 { return (cover.assetId, cover.crop) }
    if index > 12 { return (nil, [0, 0, 1, 1]) }
    let m = months.first { $0.month == index }
    return (m?.assetId, m?.crop ?? [0, 0, 1, 1])
  }
}

// MARK: - 설정 한곳 모음

/// 기능 플래그. false면 폴라로이드 요청을 미니멀로 그린다. 폴라로이드 코드는 v1.1을 위해 남긴다(templates.md 10절).
enum TemplateFlags {
  static let polaroidEnabled = false
}

/// 칸 안 정렬. 요일, 날짜 숫자, 공휴일·기념일 라벨이 모두 이 값을 따른다(templates.md 2-1).
/// 확정 전 비교용으로 .center를 쓸 수 있다. 셋을 따로 바꾸지 않는다.
enum CellAlignment { case leading, center }

enum PrintStyle {
  static let cellAlignment: CellAlignment = .leading
  /// 라벨 말줄임 폭 = 열 폭 - 이 값(mm). 다음 열 시작 전에 2mm를 남긴다.
  static let labelGapBeforeNextColumnMm: Double = 2
  static let dayPadTopMm: Double = 1.2
  static let dayToLabelGapMm: Double = 0.4
  static let labelLineSpacing: CGFloat = 1.25
  static let weekdayRowHeightMm: Double = 6
  /// 월 머리의 숫자와 영문 이름 사이 간격(mm)
  static let monthNameGapMm: Double = 3

  static var textAlignment: NSTextAlignment { cellAlignment == .center ? .center : .left }
}

/// 글꼴 이름은 여기 한 곳에만 있다. 바꾸면 PDF와 미리보기가 같이 바뀐다.
/// 값은 글꼴 파일의 PostScript 이름(name ID 6)으로 확인했다(templates.md 3절).
enum FontNames {
  static let sansRegular = "Pretendard-Regular"
  static let sansMedium = "Pretendard-Medium"
  static let sansSemiBold = "Pretendard-SemiBold"
  static let sansBold = "Pretendard-Bold"
  static let serifRegular = "GowunBatang-Regular"
  static let serifBold = "GowunBatang-Bold"

  static let sans: [String] = [sansRegular, sansMedium, sansSemiBold, sansBold]
  static let serif: [String] = [serifRegular, serifBold]
}

/// 색 (templates.md 2절). 순수 검정 금지, 본문은 #222222.
/// CMYK 값(0~1). RGB 원색을 옮긴 임시 값이라 인쇄소 교정지로 확인해야 한다(docs/design/templates.md 색 표).
/// 본문 검정은 K100만(리치 블랙 금지). 회색 계열은 K만 쓴다.
enum Palette {
  static let ink = PrintInk(c: 0, m: 0, y: 0, k: 1)            // 기존 #222222 → 본문 K100
  static let quiet = PrintInk(c: 0, m: 0, y: 0, k: 0.6)        // #6E6E73
  static let red = PrintInk(c: 0, m: 0.92, y: 0.88, k: 0.05)   // #C62828
  static let blue = PrintInk(c: 0.86, m: 0.55, y: 0, k: 0.02)  // #1C66BF
  static let accent = PrintInk(c: 0, m: 0.80, y: 0.94, k: 0.12) // #B53B0B
  static let line = PrintInk(c: 0, m: 0, y: 0, k: 0.4)         // #9A9AA0
  static let photoMissing = PrintInk(c: 0, m: 0, y: 0, k: 0.08) // #E9EBEE
  /// 폴라로이드(숨김) 전용
  static let paper = PrintInk(c: 0, m: 0.02, y: 0.05, k: 0)    // #FAF7F2
}

extension UIColor {
  convenience init(hex: UInt32) {
    self.init(
      red: CGFloat((hex >> 16) & 0xFF) / 255,
      green: CGFloat((hex >> 8) & 0xFF) / 255,
      blue: CGFloat(hex & 0xFF) / 255,
      alpha: 1
    )
  }
}

// MARK: - 레이아웃

/// 월 페이지 고정 좌표 (재단선 기준 mm, A4 세로). templates.md 8, 9, 2-1, 2-2절.
/// 격자 상자(gridTop~gridBottom)는 모든 달에서 같고, 행높이는 격자 높이 / 행 수로 정한다.
struct MonthSpec {
  let photoX: Double, photoY: Double, photoW: Double, photoH: Double
  /// 흰 패널(풀블리드). nil이면 패널 없음
  let panelX: Double?, panelY: Double?, panelW: Double?, panelH: Double?
  let left: Double, right: Double
  let numberBaseline: Double
  let weekdayTop: Double
  let ruleY: Double
  let gridTop: Double, gridBottom: Double
  let numberSize: CGFloat
  let daySize: CGFloat

  /// 8-A2 미니멀: 사진 180 x 135, 격자 x 15~195, y 186~287
  static let minimal = MonthSpec(
    photoX: 15, photoY: 15, photoW: 180, photoH: 135,
    panelX: nil, panelY: nil, panelW: nil, panelH: nil,
    left: 15, right: 195,
    numberBaseline: 168, weekdayTop: 176, ruleY: 183,
    gridTop: 186, gridBottom: 287,
    numberSize: 40, daySize: 12
  )

  /// 9-B2 풀블리드: 사진 재단 전면, 흰 패널 x 10~200 y 170~287, 격자 x 18~192, y 203~279
  static let fullbleed = MonthSpec(
    photoX: 0, photoY: 0, photoW: 210, photoH: 297,
    panelX: 10, panelY: 170, panelW: 190, panelH: 117,
    left: 18, right: 192,
    numberBaseline: 190, weekdayTop: 194, ruleY: 201,
    gridTop: 203, gridBottom: 279,
    numberSize: 36, daySize: 11
  )

  /// B5 미니멀: 사진 156 x 117 (13, 15), 격자 x 13~169, y 166~247 (templates.md 14-2, 14-8)
  static let minimalB5 = MonthSpec(
    photoX: 13, photoY: 15, photoW: 156, photoH: 117,
    panelX: nil, panelY: nil, panelW: nil, panelH: nil,
    left: 13, right: 169,
    numberBaseline: 148, weekdayTop: 156, ruleY: 163,
    gridTop: 166, gridBottom: 247,
    numberSize: 35, daySize: 12
  )

  /// B5 풀블리드: 흰 패널 x 8.5~173.5 y 140~247, 격자 x 15.5~166.5, y 170~240 (templates.md 14-5, 14-8)
  static let fullbleedB5 = MonthSpec(
    photoX: 0, photoY: 0, photoW: 182, photoH: 257,
    panelX: 8.5, panelY: 140, panelW: 165, panelH: 107,
    left: 15.5, right: 166.5,
    numberBaseline: 157, weekdayTop: 161, ruleY: 168,
    gridTop: 170, gridBottom: 240,
    numberSize: 31, daySize: 11
  )
}

/// 판형별 고정 좌표 묶음(재단선 기준 mm). A4 값은 기존 그대로, B5 값은 templates.md 14-8절.
/// 판형에 따라 달라지는 값은 여기서만 고른다. 그리기 코드는 판형을 모른다.
struct SheetSpec {
  /// 세로 위치를 글자 윗변으로 줄지, 기준선으로 줄지
  enum VAnchor {
    case top(Double)
    case baseline(Double)
  }

  /// 한 줄짜리 글자 상자. 가로는 x와 width(mm), 세로는 anchor와 heightMm로 정한다.
  struct TextBox {
    let x: Double
    let width: Double
    let heightMm: Double
    let anchor: VAnchor
    let size: CGFloat
  }

  let preset: String
  let widthMm: Double
  let heightMm: Double
  let minimal: MonthSpec
  let fullbleed: MonthSpec
  /// 미니멀 표지 사진 칸 (x, y, w, h)
  let coverPhoto: (x: Double, y: Double, w: Double, h: Double)
  /// 미니멀 표지 제목 칸. 예전 연도 자리(위치, 폭, 크기)를 그대로 쓴다. size는 시작 글자 크기
  let coverTitleBox: TextBox
  /// 미니멀 표지 제목이 줄어들 수 있는 최소 글자 크기(예전 제목 크기)
  let coverTitleMinSize: CGFloat
  /// 풀블리드 표지: 그라데이션 시작, 끝 y
  let gradientTop: Double
  let gradientBottom: Double
  /// 풀블리드 표지 제목 칸. 예전 연도 자리를 쓴다. size는 시작 글자 크기
  let fbTitleBox: TextBox
  let fbTitleMinSize: CGFloat
  /// 풀블리드 가로 원본에 "세로 사진을 고르면" 힌트를 띄우는 실효 dpi 기준 (A4 250, B5 300, 14-7절)
  let landscapeHintDpi: Double
  /// 풀블리드 실효 dpi를 도련 포함 프레임으로 잴지. B5만 true(14-7절). A4는 기존 재단 프레임을 유지한다(A4 출력 불변).
  let fullbleedDpiIncludesBleed: Bool

  static let a4 = SheetSpec(
    preset: "wall-a4", widthMm: 210, heightMm: 297,
    minimal: MonthSpec.minimal, fullbleed: MonthSpec.fullbleed,
    coverPhoto: (x: 15, y: 15, w: 180, h: 240),
    coverTitleBox: TextBox(x: 15, width: 180, heightMm: 19, anchor: .top(268), size: 54),
    coverTitleMinSize: 16,
    gradientTop: 140, gradientBottom: 230,
    fbTitleBox: TextBox(x: 15, width: 180, heightMm: 21, anchor: .top(266), size: 60),
    fbTitleMinSize: 20,
    landscapeHintDpi: 250,
    fullbleedDpiIncludesBleed: false
  )

  static let b5 = SheetSpec(
    preset: "b5", widthMm: 182, heightMm: 257,
    minimal: MonthSpec.minimalB5, fullbleed: MonthSpec.fullbleedB5,
    coverPhoto: (x: 13, y: 15, w: 156, h: 208),
    coverTitleBox: TextBox(x: 13, width: 156, heightMm: 19, anchor: .baseline(247), size: 40),
    coverTitleMinSize: 16,
    gradientTop: 121, gradientBottom: 200,
    fbTitleBox: TextBox(x: 13, width: 156, heightMm: 23, anchor: .baseline(247), size: 52),
    fbTitleMinSize: 18,
    landscapeHintDpi: 300,
    fullbleedDpiIncludesBleed: true
  )

  /// 페이지 판형에 맞는 묶음. requireMvpPage를 거친 값만 들어온다고 가정하고, 아니면 A4.
  static func of(_ page: RenderProject.Page) -> SheetSpec {
    page.preset == "b5" ? b5 : a4
  }
}

/// 월 격자 하나의 좌표(페이지 pt)와 글자 크기. 미니멀·풀블리드 고정값과 v1.1 폴라로이드 임시값이 같은 모양을 쓴다.
struct MonthGrid {
  let left: CGFloat
  let width: CGFloat
  let numberBaseline: CGFloat
  let numberSize: CGFloat
  let weekdayTop: CGFloat
  let weekdayHeight: CGFloat
  let weekSize: CGFloat
  let ruleY: CGFloat
  let top: CGFloat
  let bottom: CGFloat
  let daySize: CGFloat
  let nameSize: CGFloat
  let labelSize: CGFloat

  var colW: CGFloat { width / 7 }
}

/// 화면 미리보기와 인쇄 PDF가 같은 코드로 그려진다. 단위는 pt(1mm = 72/25.4pt).
/// 페이지 좌표는 재단 여백을 포함한 전체 크기 기준이다. 고정 좌표 함수(mmRect)는 재단선 기준 mm를 받는다.
struct Layout {
  static let ptPerMm: CGFloat = 72 / 25.4
  static let printDpi: Double = 300

  let project: RenderProject
  let page: RenderProject.Page

  /// 미니멀, 풀블리드, (숨김 중) 폴라로이드 중 하나. 알 수 없는 값은 미니멀이다.
  var template: String {
    switch project.template ?? "minimal" {
    case "fullbleed": return "fullbleed"
    case "polaroid": return TemplateFlags.polaroidEnabled ? "polaroid" : "minimal"
    default: return "minimal"
    }
  }
  var bleed: CGFloat { mm(page.bleedMm) }
  var trimW: CGFloat { mm(page.widthMm) }
  var trimH: CGFloat { mm(page.heightMm) }
  var pageSize: CGSize { CGSize(width: trimW + bleed * 2, height: trimH + bleed * 2) }
  var trimRect: CGRect { CGRect(x: bleed, y: bleed, width: trimW, height: trimH) }
  var landscape: Bool { page.widthMm > page.heightMm }
  /// 이 페이지의 판형 고정 좌표
  var sheet: SheetSpec { SheetSpec.of(page) }

  func mm(_ v: Double) -> CGFloat { CGFloat(v) * Self.ptPerMm }

  /// 재단선 기준 mm 좌표를 페이지 pt 좌표로
  func px(_ x: Double) -> CGFloat { bleed + mm(x) }
  func py(_ y: Double) -> CGFloat { bleed + mm(y) }
  func mmRect(_ x: Double, _ y: Double, _ w: Double, _ h: Double) -> CGRect {
    CGRect(x: px(x), y: py(y), width: mm(w), height: mm(h))
  }

  /// 표지 제목 칸(페이지 pt). 아래 끝은 연도 칸의 아래 끝(top 앵커는 윗변+높이, baseline 앵커는 기준선)에 맞추고,
  /// 위쪽 한계 topMm(재단선 기준 mm)까지 자란다.
  func coverTitleRect(_ box: SheetSpec.TextBox, topMm: Double) -> CGRect {
    let bottomMm: Double
    switch box.anchor {
    case .top(let v): bottomMm = v + box.heightMm
    case .baseline(let v): bottomMm = v
    }
    return mmRect(box.x, topMm, box.width, bottomMm - topMm)
  }

  /// 글자 상자. 기준선 앵커면 기준선 y에 글자 기준선이 오도록 윗변을 글꼴 ascender만큼 올린다.
  func textRect(_ t: SheetSpec.TextBox, font: UIFont) -> CGRect {
    let x = px(t.x), w = mm(t.width), h = mm(t.heightMm)
    switch t.anchor {
    case .top(let v):
      return CGRect(x: x, y: py(v), width: w, height: h)
    case .baseline(let v):
      return CGRect(x: x, y: py(v) - font.ascender, width: w, height: h)
    }
  }

  /// 사진 칸(페이지 pt). 미니멀 표지는 3:4, 미니멀 월은 4:3, 풀블리드는 재단 전면.
  func photoFrame(cover: Bool) -> CGRect {
    switch template {
    case "fullbleed":
      return trimRect
    case "polaroid":
      return legacyPolaroidFrame(cover: cover)
    default:
      if cover {
        let c = sheet.coverPhoto
        return mmRect(c.x, c.y, c.w, c.h)
      }
      let s = sheet.minimal
      return mmRect(s.photoX, s.photoY, s.photoW, s.photoH)
    }
  }

  /// 사진을 재단 여백까지 늘려 그릴 영역. 종이 가장자리에 닿는 변만 늘린다
  func photoBleedRect(_ frame: CGRect) -> CGRect {
    var r = frame
    let t = trimRect
    if abs(r.minX - t.minX) < 0.5 { r.origin.x -= bleed; r.size.width += bleed }
    if abs(r.maxX - t.maxX) < 0.5 { r.size.width += bleed }
    if abs(r.minY - t.minY) < 0.5 { r.origin.y -= bleed; r.size.height += bleed }
    if abs(r.maxY - t.maxY) < 0.5 { r.size.height += bleed }
    return r
  }

  /// 월 격자 좌표. 격자 상자는 고정이고 행높이만 행 수에 따라 정해진다(2-2)
  func grid(_ s: MonthSpec) -> MonthGrid {
    MonthGrid(
      left: px(s.left),
      width: mm(s.right - s.left),
      numberBaseline: py(s.numberBaseline),
      numberSize: s.numberSize,
      weekdayTop: py(s.weekdayTop),
      weekdayHeight: mm(PrintStyle.weekdayRowHeightMm),
      weekSize: 7,
      ruleY: py(s.ruleY),
      top: py(s.gridTop),
      bottom: py(s.gridBottom),
      daySize: s.daySize,
      nameSize: 11,
      labelSize: 6.5
    )
  }

  /// 이 칸을 300dpi로 채우는 데 필요한 원본 긴 변 픽셀 수
  func neededPixels(frame: CGRect, crop: [Double], asset: PHAsset) -> Int {
    let c = normalizedCrop(crop)
    let wIn = Double(frame.width) / 72, hIn = Double(frame.height) / 72
    let needW = wIn * Self.printDpi / max(0.01, c[2])
    let needH = hIn * Self.printDpi / max(0.01, c[3])
    let longSide = max(asset.pixelWidth, asset.pixelHeight)
    let ratio = max(needW / Double(max(1, asset.pixelWidth)), needH / Double(max(1, asset.pixelHeight)))
    // 여유 10%, 원본보다 크게 키우지 않는다
    return min(longSide, Int(Double(longSide) * ratio * 1.1))
  }

  /// crop을 칸에 맞춰 실제로 쓰는 원본 비율(가운데 기준 aspect fill)
  func effectiveDpi(frame: CGRect, crop: [Double], asset: PHAsset) -> Int {
    let c = normalizedCrop(crop)
    let pxW = Double(asset.pixelWidth) * c[2], pxH = Double(asset.pixelHeight) * c[3]
    return Int(min(pxW / (Double(frame.width) / 72), pxH / (Double(frame.height) / 72)).rounded())
  }

  /// dpi 계산에 쓰는 칸 프레임. 풀블리드는 판형이 정한 대로 도련 포함 여부가 다르다(SheetSpec.fullbleedDpiIncludesBleed)
  func dpiFrame(cover: Bool) -> CGRect {
    let frame = photoFrame(cover: cover)
    return template == "fullbleed" && sheet.fullbleedDpiIncludesBleed ? photoBleedRect(frame) : frame
  }

  func normalizedCrop(_ crop: [Double]) -> [Double] {
    guard crop.count == 4, crop[2] > 0, crop[3] > 0 else { return [0, 0, 1, 1] }
    return crop
  }

  // MARK: 폴라로이드 (숨김, v1.1 재검토 전까지 옛 계산 유지)

  private func legacyPolaroidFrame(cover: Bool) -> CGRect {
    let inset = mm(page.safeMm + 7)
    let w = mm(page.photoWidthMm) - inset * 2
    let h = w * CGFloat(page.photoHeightMm / page.photoWidthMm)
    if landscape {
      let margin = (trimH - h) / 2
      return CGRect(x: bleed + margin, y: bleed + margin, width: w, height: h)
    }
    return CGRect(x: bleed + (trimW - w) / 2, y: bleed + inset, width: w, height: h)
  }
}

// MARK: - 글꼴

/// 글꼴 로딩. 필요한 글꼴이 모두 있는지 먼저 확인한다. 확인 뒤에는 이름이 있다고 보고 바로 쓴다.
struct Fonts {
  let serif: Bool

  enum SansWeight {
    case regular, medium, semiBold, bold
    var name: String {
      switch self {
      case .regular: return FontNames.sansRegular
      case .medium: return FontNames.sansMedium
      case .semiBold: return FontNames.sansSemiBold
      case .bold: return FontNames.sansBold
      }
    }
  }

  /// 쓸 글꼴이 앱에 없으면 FontMissingException. 렌더 시작 전에 부른다.
  static func verify(serif: Bool) throws {
    let names = FontNames.sans + (serif ? FontNames.serif : [])
    for n in names where UIFont(name: n, size: 10) == nil {
      throw FontMissingException(n)
    }
  }

  func sans(_ size: CGFloat, _ weight: SansWeight) -> UIFont { named(weight.name, size) }

  /// 표지 제목. 명조 옵션이면 Gowun Batang Bold
  func title(_ size: CGFloat) -> UIFont {
    serif ? named(FontNames.serifBold, size) : named(FontNames.sansSemiBold, size)
  }

  /// 영문 월 이름. 명조 옵션이면 Gowun Batang Regular
  func monthName(_ size: CGFloat) -> UIFont {
    serif ? named(FontNames.serifRegular, size) : named(FontNames.sansMedium, size)
  }

  /// verify()를 먼저 거쳐서 여기서 nil이 나오지 않는다. 시스템 글꼴 값은 형식상의 기본값이다.
  private func named(_ name: String, _ size: CGFloat) -> UIFont {
    UIFont(name: name, size: size) ?? UIFont.systemFont(ofSize: size)
  }
}

// MARK: - 그리기

/// 페이지 한 장을 현재 UIKit 컨텍스트에 그린다.
final class PageDrawer {
  let layout: Layout
  let fonts: Fonts
  /// true면 PDF용: 사진을 CMYK로 바꾸고, 투명 효과(꽉 찬 표지 스크림)를 불투명 비트맵으로 평탄화한다.
  /// false면 미리보기(PNG)용 RGB 그리기.
  let cmyk: Bool
  private(set) var currentContext: CGContext?

  init(layout: Layout, cmyk: Bool = false) {
    self.layout = layout
    self.fonts = Fonts(serif: layout.project.font == "serif")
    self.cmyk = cmyk
  }

  private static let monthNames = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"]

  /// 한 페이지를 그리고, 이 페이지에서 생긴 경고 문구를 돌려준다.
  @discardableResult
  func draw(index: Int, image: CGImage?, in ctx: CGContext) -> [String] {
    currentContext = ctx
    ctx.setFillColor(PrintInk.white.cg)
    ctx.fill(CGRect(origin: .zero, size: layout.pageSize))
    if index == 0 {
      return drawCover(image: image, ctx: ctx)
    }
    // 뒷표지는 흰 종이만 나온다(연도 없음). 위에서 이미 흰색으로 채웠다
    if index >= Renderer.backCoverIndex {
      return []
    }
    switch layout.template {
    case "fullbleed": return drawMonth(month: index, image: image, spec: layout.sheet.fullbleed, ctx: ctx)
    case "polaroid": return drawPolaroid(month: index, image: image, ctx: ctx)
    default: return drawMonth(month: index, image: image, spec: layout.sheet.minimal, ctx: ctx)
    }
  }

  // MARK: 표지, 뒷표지

  /// 표지. 연도는 자동으로 넣지 않는다. 글자는 꾸미기에서 쓴 표지 제목뿐이고, 제목이 비면 사진만 나온다.
  /// 반환값은 PDF 경고 문구(제목이 너무 길어 잘린 경우)
  private func drawCover(image: CGImage?, ctx: CGContext) -> [String] {
    let frame = layout.photoFrame(cover: true)
    if cmyk && layout.template == "fullbleed" {
      drawFlattenedFullbleedCover(image: image, ctx: ctx)
    } else {
      drawPhoto(image, crop: layout.project.cover.crop, frame: frame, ctx: ctx)
    }

    let sheet = layout.sheet
    if layout.template == "fullbleed" {
      // PDF에서는 스크림이 평탄화 비트맵에 이미 들어 있다. 미리보기만 여기서 알파로 그린다.
      if !cmyk { drawScrim(ctx: ctx) }
      guard let title = coverTitleText() else { return [] }
      // 그라데이션 시작에서 10mm 아래까지 위로 자란다
      return drawCoverTitle(title, box: sheet.fbTitleBox, minSize: sheet.fbTitleMinSize,
                            topMm: sheet.gradientTop + 10, color: PrintInk.white, font: fonts.title)
    }
    guard let title = coverTitleText() else { return [] }
    // 미니멀은 사진 아래 3mm까지 위로 자란다
    let photo = sheet.coverPhoto
    return drawCoverTitle(title, box: sheet.coverTitleBox, minSize: sheet.coverTitleMinSize,
                          topMm: photo.y + photo.h + 3, color: Palette.ink, font: fonts.title)
  }

  /// 표지 제목 글. 꾸미기의 표지 제목 칸 글자 그대로만 쓴다(앞뒤 공백만 뺀다). 이름(subject.name)은 여기서 읽지 않는다.
  /// 비었으면 nil. 연도 자동 표기와 "{연도} 달력" 기본값 특례는 없다.
  private func coverTitleText() -> String? {
    let typed = (layout.project.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    return typed.isEmpty ? nil : typed
  }

  /// 제목 한 덩어리를 연도 자리에 그린다. 글자 크기는 시작 크기에서 1pt씩 줄여 2줄 안에 드는 가장 큰 크기로 맞춘다.
  /// 최소 크기에서도 안 들면 말줄임으로 끊기므로 경고를 낸다. 미리보기와 PDF가 같은 코드를 탄다.
  private func drawCoverTitle(
    _ title: String,
    box: SheetSpec.TextBox,
    minSize: CGFloat,
    topMm: Double,
    color: PrintInk,
    font: (CGFloat) -> UIFont
  ) -> [String] {
    let rect = layout.coverTitleRect(box, topMm: topMm)
    let size = Self.fitCoverTitle(title, width: rect.width, height: rect.height, start: box.size, minSize: minSize, font: font)
    text(title, in: rect, font: font(size), color: color, lines: 2, align: .left, bottom: true, lineMultiple: Self.titleLineMultiple)
    if !Self.titleFits(title, width: rect.width, height: rect.height, font: font(size)) {
      return ["표지 제목이 너무 길어 끝이 잘렸어요. 짧게 바꿔 주세요"]
    }
    return []
  }

  /// 제목 줄 간격(여러 줄 글자 칸 높이 계산과 그리기에 같이 쓴다)
  static let titleLineMultiple: CGFloat = 1.3

  /// 2줄 안에 드는 가장 큰 글자 크기. start에서 1pt씩 내려가다 minSize에서 멈춘다.
  static func fitCoverTitle(_ s: String, width: CGFloat, height: CGFloat, start: CGFloat, minSize: CGFloat, font: (CGFloat) -> UIFont) -> CGFloat {
    var size = start
    while size > minSize {
      if titleFits(s, width: width, height: height, font: font(size)) { return size }
      size -= 1
    }
    return minSize
  }

  /// 글이 칸 안에 2줄 이하로 전부 들어가는지. GlyphText.drawMulti와 같은 CoreText 설정으로 잰다.
  static func titleFits(_ s: String, width: CGFloat, height: CGFloat, font: UIFont) -> Bool {
    let style = NSMutableParagraphStyle()
    style.alignment = .left
    style.lineBreakMode = .byWordWrapping
    style.lineHeightMultiple = titleLineMultiple
    let attrs: [NSAttributedString.Key: Any] = [
      NSAttributedString.Key(kCTFontAttributeName as String): CTFontCreateWithName(font.fontName as CFString, font.pointSize, nil),
      .paragraphStyle: style,
    ]
    let str = NSAttributedString(string: s, attributes: attrs)
    let frame = CTFramesetterCreateFrame(
      CTFramesetterCreateWithAttributedString(str), CFRangeMake(0, 0),
      CGPath(rect: CGRect(x: 0, y: 0, width: width, height: height), transform: nil), nil
    )
    let lines = CTFrameGetLines(frame) as! [CTLine]
    let visible = CTFrameGetVisibleStringRange(frame)
    return lines.count <= 2 && visible.location + visible.length >= str.length
  }

  /// 꽉 찬 표지 스크림(미리보기용 알파 그리기). 재단 gradientTop에서 투명, gradientBottom에서 검정 60%, 그 아래는 60% 유지
  private func drawScrim(ctx: CGContext) {
    let sheet = layout.sheet
    let pageH = layout.pageSize.height
    let yTop = layout.py(sheet.gradientTop), yBottom = layout.py(sheet.gradientBottom)
    if let g = CGGradient(
      colorsSpace: CGColorSpaceCreateDeviceRGB(),
      colors: [UIColor(white: 0, alpha: 0).cgColor, UIColor(white: 0, alpha: 0.6).cgColor] as CFArray,
      locations: [0, 1]
    ) {
      ctx.saveGState()
      ctx.clip(to: CGRect(x: 0, y: yTop, width: layout.pageSize.width, height: yBottom - yTop))
      ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: yTop), end: CGPoint(x: 0, y: yBottom), options: [])
      ctx.restoreGState()
    }
    ctx.setFillColor(CGColor(gray: 0, alpha: 0.6))
    ctx.fill(CGRect(x: 0, y: yBottom, width: layout.pageSize.width, height: pageH - yBottom))
  }

  /// PDF 꽉 찬 표지: 사진, 스크림을 300dpi RGB 비트맵 한 장에 합쳐 굳힌 뒤 CMYK 이미지로 넣는다.
  /// PDF에 투명 그룹, SMask, 알파 채우기가 남지 않는다. 글자는 이 위에 벡터로 그린다.
  private func drawFlattenedFullbleedCover(image: CGImage?, ctx: CGContext) {
    let s = CGFloat(Layout.printDpi / 72)
    let size = layout.pageSize
    let pw = Int((size.width * s).rounded()), ph = Int((size.height * s).rounded())
    guard let bmp = CGContext(
      data: nil, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue
    ) else {
      drawPhoto(image, crop: layout.project.cover.crop, frame: layout.photoFrame(cover: true), ctx: ctx)
      return
    }
    // 위에서 아래로 쓰는 좌표(pt)를 픽셀로 옮긴다
    bmp.translateBy(x: 0, y: CGFloat(ph))
    bmp.scaleBy(x: s, y: -s)
    drawPhoto(image, crop: layout.project.cover.crop, frame: layout.photoFrame(cover: true), ctx: bmp, toCMYK: false)
    drawScrim(ctx: bmp)
    guard let flat = bmp.makeImage(), let cmykImage = PrintImage.cmyk(flat) else { return }
    // JPEG 압축본이 실패하면 CMYK 비트맵 그대로 쓴다
    let picture = PrintImage.jpeg(cmykImage) ?? cmykImage
    PrintImage.draw(picture, in: CGRect(origin: .zero, size: size), ctx: ctx)
  }

  // MARK: 월 페이지

  private func drawMonth(month: Int, image: CGImage?, spec: MonthSpec, ctx: CGContext) -> [String] {
    let frame = layout.photoFrame(cover: false)
    drawPhoto(image, crop: layout.project.photo(at: month).crop, frame: frame, ctx: ctx)
    if let px = spec.panelX, let py = spec.panelY, let pw = spec.panelW, let ph = spec.panelH {
      // 불투명 흰 패널(직사각형). 투명도를 쓰지 않아 PDF 평탄화 위험을 없앤다
      ctx.setFillColor(PrintInk.white.cg)
      ctx.fill(layout.mmRect(px, py, pw, ph))
    }
    return drawCalendar(month: month, grid: layout.grid(spec), ctx: ctx)
  }

  // MARK: 폴라로이드 (숨김, 기능 플래그 꺼짐)

  private func drawPolaroid(month: Int, image: CGImage?, ctx: CGContext) -> [String] {
    ctx.setFillColor(Palette.paper.cg)
    ctx.fill(CGRect(origin: .zero, size: layout.pageSize))
    let frame = layout.photoFrame(cover: false)
    let border = layout.mm(4)
    let memo = layout.project.months.first { $0.month == month }?.memo ?? ""
    let memoH = layout.mm(12)
    let card = CGRect(x: frame.minX - border, y: frame.minY - border, width: frame.width + border * 2, height: frame.height + border + memoH)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: layout.mm(0.8)), blur: layout.mm(2.5), color: UIColor(white: 0, alpha: 0.18).cgColor)
    ctx.setFillColor(PrintInk.white.cg)
    ctx.fill(card)
    ctx.restoreGState()
    drawPhoto(image, crop: layout.project.photo(at: month).crop, frame: frame, ctx: ctx, extendToBleed: false)
    if !memo.isEmpty {
      text(memo, in: CGRect(x: frame.minX, y: frame.maxY + layout.mm(2), width: frame.width, height: memoH - layout.mm(3)),
           font: fonts.sans(layout.mm(5), .regular), color: Palette.quiet, align: .center)
    }
    let safe = layout.mmRect(5, 5, 200, 287)
    let gap = layout.mm(7)
    let area: CGRect
    if layout.landscape {
      area = CGRect(x: card.maxX + gap, y: safe.minY, width: safe.maxX - card.maxX - gap, height: safe.height)
    } else {
      area = CGRect(x: safe.minX, y: card.maxY + gap, width: safe.width, height: safe.maxY - card.maxY - gap)
    }
    return drawCalendar(month: month, grid: legacyPolaroidGrid(area), ctx: ctx)
  }

  /// 폴라로이드 임시 격자(옛 비례 계산). v1.1에서 다시 정한다.
  private func legacyPolaroidGrid(_ area: CGRect) -> MonthGrid {
    let unit = min(area.width / 7, area.height / 8)
    let headerH = unit * 1.5
    let weekY = area.minY + headerH + unit * 0.25
    let weekH = unit * 0.5
    return MonthGrid(
      left: area.minX,
      width: area.width,
      numberBaseline: area.minY + headerH * 0.85,
      numberSize: headerH * 0.85,
      weekdayTop: weekY,
      weekdayHeight: weekH,
      weekSize: unit * 0.28,
      ruleY: weekY + weekH,
      top: weekY + weekH + unit * 0.15,
      bottom: area.maxY,
      daySize: unit * 0.36,
      nameSize: unit * 0.32,
      labelSize: unit * 0.2
    )
  }

  // MARK: 사진

  /// crop 영역을 frame에 aspect fill로 그리고, 가능하면 종이 끝 변은 재단 여백까지 이어 그린다
  private func drawPhoto(_ image: CGImage?, crop: [Double], frame: CGRect, ctx: CGContext, extendToBleed: Bool = true, toCMYK: Bool = true) {
    let target = extendToBleed ? layout.photoBleedRect(frame) : frame
    guard let image else {
      ctx.setFillColor(Palette.photoMissing.cg)
      ctx.fill(target)
      return
    }
    let iw = CGFloat(image.width), ih = CGFloat(image.height)
    let c = layout.normalizedCrop(crop)
    var src = CGRect(x: CGFloat(c[0]) * iw, y: CGFloat(c[1]) * ih, width: CGFloat(c[2]) * iw, height: CGFloat(c[3]) * ih)
    // crop 비율이 칸과 다르면 가운데 기준으로 맞춘다
    let frameAspect = frame.width / frame.height
    if src.width / src.height > frameAspect {
      let w = src.height * frameAspect
      src.origin.x += (src.width - w) / 2
      src.size.width = w
    } else {
      let h = src.width / frameAspect
      src.origin.y += (src.height - h) / 2
      src.size.height = h
    }
    // 재단 여백까지 같은 배율로 넓힌다. 사진 밖으로 나가면 넓힌 영역에 맞춰 다시 채운다
    let scale = src.width / frame.width
    var ext = CGRect(
      x: src.minX - (frame.minX - target.minX) * scale,
      y: src.minY - (frame.minY - target.minY) * scale,
      width: target.width * scale,
      height: target.height * scale
    )
    let bounds = CGRect(x: 0, y: 0, width: iw, height: ih)
    if !bounds.contains(ext) {
      ext = ext.intersection(bounds)
      let a = target.width / target.height
      if ext.width / ext.height > a {
        let w = ext.height * a
        ext.origin.x += (ext.width - w) / 2
        ext.size.width = w
      } else {
        let h = ext.width / a
        ext.origin.y += (ext.height - h) / 2
        ext.size.height = h
      }
    }
    guard let cropped = image.cropping(to: ext.integral) else { return }
    // PDF 사진은 CMYK 비트맵으로 넣는다. 미리보기(RGB)나 평탄화 중간 단계는 RGB 그대로
    // 칸 크기(300dpi 픽셀)로 줄여 CMYK로 만든다. 원본 해상도 CMYK 사본을 피하려는 것
    let pxScale = CGFloat(Layout.printDpi / 72)
    let pxSize = CGSize(width: target.width * pxScale, height: target.height * pxScale)
    // CMYK 사진은 JPEG(DCT)로 압축해 넣는다(용량). JPEG가 실패하면 CMYK 비트맵, 그것도 실패하면 원본
    var picture = cropped
    if toCMYK && cmyk, let c = PrintImage.cmyk(cropped, size: pxSize) {
      picture = PrintImage.jpeg(c) ?? c
    }
    ctx.saveGState()
    ctx.clip(to: target)
    PrintImage.draw(picture, in: target, ctx: ctx)
    ctx.restoreGState()
  }

  // MARK: 달력

  /// 격자 하나를 그린다. 머리(월 숫자, 영문 이름), 요일 줄과 선, 날짜 칸.
  /// 칸 안 요소는 모두 PrintStyle.cellAlignment 하나를 따른다.
  private func drawCalendar(month: Int, grid g: MonthGrid, ctx: CGContext) -> [String] {
    var warnings: [String] = []
    let year = layout.project.calendarYear
    let mondayFirst = layout.project.weekStart == "mon"
    let colW = g.colW
    // 라벨 말줄임 폭: 열 폭 - 2mm (다음 열 시작 전 남김)
    let labelCap = colW - layout.mm(PrintStyle.labelGapBeforeNextColumnMm)

    // 머리: 큰 월 숫자와 영문 이름. 두 글자의 기준선을 같게 맞춘다.
    let numFont = fonts.sans(g.numberSize, .bold)
    let nameFont = fonts.monthName(g.nameSize)
    let numW = ("\(month)" as NSString).size(withAttributes: [.font: numFont]).width
    text("\(month)", in: CGRect(x: g.left, y: g.numberBaseline - numFont.ascender, width: numW + 2, height: numFont.lineHeight),
         font: numFont, color: Palette.ink)
    let nameX = g.left + numW + layout.mm(PrintStyle.monthNameGapMm)
    text("\(Self.monthNames[month - 1]) \(year)",
         in: CGRect(x: nameX, y: g.numberBaseline - nameFont.ascender, width: g.width - (nameX - g.left), height: nameFont.lineHeight),
         font: nameFont, color: Palette.quiet)

    // 요일 줄
    let labels = mondayFirst ? ["월", "화", "수", "목", "금", "토", "일"] : ["일", "월", "화", "수", "목", "금", "토"]
    let weekFont = fonts.sans(g.weekSize, .medium)
    for (i, l) in labels.enumerated() {
      let color = l == "일" ? Palette.red : l == "토" ? Palette.blue : Palette.quiet
      text(l, in: cellRect(g, col: i, y: g.weekdayTop, height: g.weekdayHeight), font: weekFont, color: color, align: PrintStyle.textAlignment)
    }
    // 요일 구분선: 격자 L부터 R까지, 0.25pt
    ctx.setStrokeColor(Palette.line.cg)
    ctx.setLineWidth(0.25)
    ctx.move(to: CGPoint(x: g.left, y: g.ruleY))
    ctx.addLine(to: CGPoint(x: g.left + g.width, y: g.ruleY))
    ctx.strokePath()

    // 날짜. 행 수는 월마다 4~6, 행높이 = 격자 높이 / 행 수
    let cal = CalendarRules.calendar // Asia/Seoul, Ranker와 같은 기준
    guard let first = cal.date(from: DateComponents(year: year, month: month, day: 1)),
          let days = cal.range(of: .day, in: .month, for: first)?.count else { return warnings }
    let weekday = cal.component(.weekday, from: first) // 1 = 일요일
    let offset = mondayFirst ? (weekday + 5) % 7 : weekday - 1
    let rows = Int(ceil(Double(offset + days) / 7))
    let rowH = (g.bottom - g.top) / CGFloat(rows)

    let holidays = Dictionary((layout.project.holidays ?? []).map { ($0.date, $0.label) }, uniquingKeysWith: { a, _ in a })
    let events = Dictionary(grouping: layout.project.events ?? [], by: { $0.date }).mapValues { $0.map(\.label).joined(separator: ", ") }
    let dayFont = fonts.sans(g.daySize, .medium)
    let labelFont = fonts.sans(g.labelSize, .regular)
    let labelStep = max(labelFont.lineHeight, g.labelSize * PrintStyle.labelLineSpacing)
    let padTop = layout.mm(PrintStyle.dayPadTopMm)
    let gap = layout.mm(PrintStyle.dayToLabelGapMm)
    var truncated = 0
    var dropped = 0

    for d in 1...days {
      let idx = offset + d - 1
      let col = idx % 7, row = idx / 7
      let cellY = g.top + rowH * CGFloat(row)
      let cellBottom = cellY + rowH
      let key = String(format: "%04d-%02d-%02d", year, month, d)
      let isSunday = mondayFirst ? col == 6 : col == 0
      let isSaturday = mondayFirst ? col == 5 : col == 6
      let holiday = holidays[key]
      let color = (isSunday || holiday != nil) ? Palette.red : isSaturday ? Palette.blue : Palette.ink

      text("\(d)", in: cellRect(g, col: col, y: cellY + padTop, height: dayFont.lineHeight),
           font: dayFont, color: color, align: PrintStyle.textAlignment)

      var labelY = cellY + padTop + dayFont.lineHeight + gap
      // 라벨 한 줄을 그린다. 말줄임이 일어났으면 true
      func drawLabel(_ s: String, color: PrintInk) -> Bool {
        let w = (s as NSString).size(withAttributes: [.font: labelFont]).width
        text(s, in: cellRect(g, col: col, y: labelY, height: labelStep, labelWidth: labelCap),
             font: labelFont, color: color, align: PrintStyle.textAlignment)
        return w > labelCap
      }
      // 공휴일이 첫 줄, 기념일이 둘째 줄. 칸에 자리가 없으면 뺀다
      if let h = holiday {
        if labelY + labelStep <= cellBottom {
          if drawLabel(h, color: Palette.red) { truncated += 1 }
          labelY += labelStep
        } else {
          dropped += 1
        }
      }
      if let e = events[key] {
        if labelY + labelStep <= cellBottom {
          if drawLabel(e, color: Palette.accent) { truncated += 1 }
        } else {
          dropped += 1
        }
      }
    }

    if truncated > 0 { warnings.append("\(month)월: 긴 이름 \(truncated)개를 칸에 맞게 줄였어요") }
    if dropped > 0 { warnings.append("\(month)월: 칸에 자리가 없어 이름 \(dropped)개를 뺐어요") }
    return warnings
  }

  /// 열 x 위치. 정렬이 .leading이면 열 시작에 붙이고, .center이면 열 가운데에 맞춘다.
  /// labelWidth가 있으면 라벨 폭(열 폭 - 2mm)을 쓰되 중심은 같다.
  private func cellRect(_ g: MonthGrid, col: Int, y: CGFloat, height: CGFloat, labelWidth: CGFloat? = nil) -> CGRect {
    let w = labelWidth ?? g.colW
    let x = g.left + g.colW * CGFloat(col)
    let inset = PrintStyle.cellAlignment == .center ? (g.colW - w) / 2 : 0
    return CGRect(x: x + inset, y: y, width: w, height: height)
  }

  // MARK: 글자

  /// 글자는 폰트가 아니라 글리프 경로(도형)로 그린다. PDF에 /Font 리소스가 남지 않는다.
  private func text(
    _ s: String,
    in rect: CGRect,
    font: UIFont,
    color: PrintInk,
    lines: Int = 1,
    align: NSTextAlignment = .left,
    bottom: Bool = false,
    lineMultiple: CGFloat = 1
  ) {
    guard let ctx = currentContext else { return }
    GlyphText.draw(s, in: rect, font: font, ink: color, ctx: ctx, lines: lines, align: align, bottom: bottom, lineMultiple: lineMultiple)
  }
}

// MARK: - PDF·미리보기

enum Renderer {
  static var exportsDirectory: URL {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("CalendarCore/exports", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  static var previewsDirectory: URL {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("CalendarCore/previews", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  /// 표지 + 12개월 + 뒷표지
  static let pageCount = 14
  static let backCoverIndex = 13

  /// 허용 판형: A4 세로(wall-a4, 유료), B5 세로(b5, 무료). 고정 mm 좌표가 이 크기를 가정하므로 다른 값은 거부한다.
  private static func requireMvpPage(_ p: RenderProject.Page) throws {
    let a4 = p.preset == "wall-a4" && p.widthMm == 210 && p.heightMm == 297
    let b5 = p.preset == "b5" && p.widthMm == 182 && p.heightMm == 257
    guard a4 || b5 else {
      throw InvalidProjectException("지원하지 않는 판형이에요 (wall-a4, b5만): \(p.preset) \(p.widthMm)x\(p.heightMm)")
    }
  }

  /// 300dpi 인쇄용 PDF. 페이지마다 원본을 필요한 크기로만 풀어 그리고 바로 놓아 메모리를 아낀다.
  static func renderPdf(
    project: RenderProject,
    page: RenderProject.Page,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool
  ) async throws -> [String: Any] {
    try requireMvpPage(page)
    try Fonts.verify(serif: project.font == "serif")
    let layout = Layout(project: project, page: page)
    let drawer = PageDrawer(layout: layout, cmyk: true)
    var warnings: [String] = []
    if (project.holidays ?? []).isEmpty {
      warnings.append("\(project.calendarYear)년 공휴일 목록이 없어 공휴일 표시가 없어요")
    }

    // 원본을 먼저 모두 받아 둔다(이미 받았으면 캐시). PDF 그리기는 동기라 그 안에서 기다릴 수 없다.
    var files: [Int: (URL, PHAsset)] = [:]
    for i in 0..<backCoverIndex {
      if isCancelled() { throw CancelledException() }
      let (assetId, crop) = project.photo(at: i)
      guard let assetId else {
        warnings.append("\(label(i)): 사진이 없어 빈 칸으로 넣었어요")
        continue
      }
      guard let asset = PhotoLoader.asset(assetId) else {
        warnings.append("\(label(i)): 사진이 지워져 빈 칸으로 넣었어요")
        continue
      }
      let file = try await PhotoLoader.prepareOriginal(asset)
      files[i] = (file, asset)
      let dpi = layout.effectiveDpi(frame: layout.dpiFrame(cover: i == 0), crop: crop, asset: asset)
      // 풀블리드 가로 원본이 판형 기준 dpi에 못 미치면 세로 사진을 권한다(templates.md 6절, 14-7절). 경고가 아니라 안내.
      let landscapeHint = layout.template == "fullbleed" && asset.pixelWidth > asset.pixelHeight
        && Double(dpi) < layout.sheet.landscapeHintDpi
        ? " 세로 사진을 고르면 더 선명하게 인쇄돼요" : ""
      if dpi < 150 {
        warnings.append("\(label(i)): 해상도가 많이 낮아요 (\(dpi)dpi)\(landscapeHint)")
      } else if dpi < 250 {
        warnings.append("\(label(i)): 해상도가 조금 낮아요 (\(dpi)dpi)\(landscapeHint)")
      } else if !landscapeHint.isEmpty {
        warnings.append("\(label(i)):\(landscapeHint)")
      }
    }

    let name = fileName(project)
    let url = exportsDirectory.appendingPathComponent(name)
    try? FileManager.default.removeItem(at: url)
    let bounds = CGRect(origin: .zero, size: layout.pageSize)
    let format = UIGraphicsPDFRendererFormat()
    format.documentInfo = [
      kCGPDFContextTitle as String: docTitle(project),
      kCGPDFContextCreator as String: "또 한 살",
    ]
    let renderer = UIGraphicsPDFRenderer(bounds: bounds, format: format)
    var cancelled = false
    var decodeFailedAt: String?
    try renderer.writePDF(to: url) { ctx in
      for i in 0..<pageCount {
        if isCancelled() { cancelled = true; return }
        autoreleasepool {
          var image: CGImage?
          if let entry = files[i] {
            let (file, asset) = entry
            let frame = layout.photoFrame(cover: i == 0)
            let px = layout.neededPixels(frame: layout.photoBleedRect(frame), crop: project.photo(at: i).crop, asset: asset)
            image = PhotoLoader.decode(file, maxPixel: px)
            if image == nil && decodeFailedAt == nil { decodeFailedAt = label(i) }
          }
          ctx.beginPage()
          warnings.append(contentsOf: drawer.draw(index: i, image: image, in: ctx.cgContext))
        }
        progress(i + 1, pageCount)
      }
    }
    if cancelled {
      try? FileManager.default.removeItem(at: url)
      throw CancelledException()
    }
    if let at = decodeFailedAt {
      try? FileManager.default.removeItem(at: url)
      throw ImageDecodeFailedException(at)
    }
    PhotoLoader.pruneOriginals()
    return ["uri": url.absoluteString, "pages": pageCount, "warnings": warnings]
  }

  /// 미리보기 PNG. 가로 1000px, 사진 1400px, 워터마크 없음 (12/11 흐름 결정: 무료도 미리보기 워터마크 없음).
  static func renderPreview(project: RenderProject, index: Int) async throws -> String {
    try requireMvpPage(project.page)
    try Fonts.verify(serif: project.font == "serif")
    let layout = Layout(project: project, page: project.page)
    let drawer = PageDrawer(layout: layout)
    var image: CGImage?
    if let id = project.photo(at: index).assetId, let asset = PhotoLoader.asset(id) {
      image = await PhotoLoader.image(asset, side: 1400, network: true)
    }
    let size = layout.pageSize
    let targetWidth: CGFloat = 1000
    let scale = targetWidth / size.width
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let png = UIGraphicsImageRenderer(size: CGSize(width: size.width * scale, height: size.height * scale), format: format).pngData { ctx in
      ctx.cgContext.scaleBy(x: scale, y: scale)
      drawer.draw(index: index, image: image, in: ctx.cgContext)
    }
    prunePreviews()
    let url = previewsDirectory.appendingPathComponent("\(UUID().uuidString).png")
    try png.write(to: url, options: .atomic)
    return url.absoluteString
  }

  private static func prunePreviews() {
    let fm = FileManager.default
    guard let files = try? fm.contentsOfDirectory(at: previewsDirectory, includingPropertiesForKeys: [.contentModificationDateKey]),
          files.count > 60 else { return }
    let sorted = files.sorted {
      let a = (try? $0.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
      let b = (try? $1.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
      return a < b
    }
    for f in sorted.prefix(files.count - 40) { try? fm.removeItem(at: f) }
  }

  private static func label(_ i: Int) -> String { i == 0 ? "표지" : "\(i)월" }

  /// PDF 제목과 파일 이름. 연도를 붙이지 않는다. 제목이 비면 "달력", 아니면 쓴 제목 그대로
  private static func docTitle(_ p: RenderProject) -> String {
    let t = (p.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? "달력" : t
  }

  private static func fileName(_ p: RenderProject) -> String {
    let base = docTitle(p)
      .components(separatedBy: CharacterSet(charactersIn: "/\\?%*|\"<>:"))
      .joined()
      .trimmingCharacters(in: .whitespacesAndNewlines)
    return "\(base.isEmpty ? "달력" : base) (\(p.page.preset)).pdf"
  }
}
