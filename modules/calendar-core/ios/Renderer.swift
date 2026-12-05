import Foundation
import CoreGraphics
import ExpoModulesCore
@preconcurrency import Photos
import UIKit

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

  /// 0 = 표지, 1~12 = 달
  func photo(at index: Int) -> (assetId: String?, crop: [Double]) {
    if index == 0 { return (cover.assetId, cover.crop) }
    let m = months.first { $0.month == index }
    return (m?.assetId, m?.crop ?? [0, 0, 1, 1])
  }
}

// MARK: - 레이아웃

/// 화면 미리보기와 인쇄 PDF가 같은 코드로 그려진다. 단위는 pt(1mm = 72/25.4pt).
/// 페이지 좌표는 재단 여백을 포함한 전체 크기 기준이다.
struct Layout {
  static let ptPerMm: CGFloat = 72 / 25.4
  static let printDpi: Double = 300

  let project: RenderProject
  let page: RenderProject.Page

  var template: String { project.template ?? "minimal" }
  var bleed: CGFloat { mm(page.bleedMm) }
  var safe: CGFloat { mm(page.safeMm) }
  var trimW: CGFloat { mm(page.widthMm) }
  var trimH: CGFloat { mm(page.heightMm) }
  var pageSize: CGSize { CGSize(width: trimW + bleed * 2, height: trimH + bleed * 2) }
  var trimRect: CGRect { CGRect(x: bleed, y: bleed, width: trimW, height: trimH) }
  var safeRect: CGRect { trimRect.insetBy(dx: safe, dy: safe) }
  var landscape: Bool { page.widthMm > page.heightMm }

  func mm(_ v: Double) -> CGFloat { CGFloat(v) * Self.ptPerMm }

  /// 사진 칸(재단선 기준). JS photoFrameMm와 같은 규칙.
  func photoFrame(cover: Bool) -> CGRect {
    if cover || template == "fullbleed" { return trimRect }
    let w: CGFloat, h: CGFloat
    if template == "polaroid" {
      let inset = mm(page.safeMm + 7)
      w = mm(page.photoWidthMm) - inset * 2
      h = w * CGFloat(page.photoHeightMm / page.photoWidthMm)
    } else {
      w = mm(page.photoWidthMm)
      h = mm(page.photoHeightMm)
    }
    if landscape {
      // 탁상형: 왼쪽에 사진, 위아래 가운데
      let margin = (trimH - h) / 2
      return CGRect(x: bleed + margin, y: bleed + margin, width: w, height: h)
    }
    if template == "polaroid" {
      let inset = mm(page.safeMm + 7)
      return CGRect(x: bleed + (trimW - w) / 2, y: bleed + inset, width: w, height: h)
    }
    return CGRect(x: bleed, y: bleed, width: w, height: h)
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

  func normalizedCrop(_ crop: [Double]) -> [Double] {
    guard crop.count == 4, crop[2] > 0, crop[3] > 0 else { return [0, 0, 1, 1] }
    return crop
  }
}

// MARK: - 그리기

/// 페이지 한 장을 현재 UIKit 컨텍스트에 그린다.
struct PageDrawer {
  let layout: Layout
  let fonts: Fonts

  init(layout: Layout) {
    self.layout = layout
    self.fonts = Fonts(serif: layout.project.font == "serif")
  }

  static let ink = UIColor(red: 0.11, green: 0.11, blue: 0.12, alpha: 1)
  static let quiet = UIColor(red: 0.42, green: 0.42, blue: 0.44, alpha: 1)
  static let red = UIColor(red: 0.85, green: 0.19, blue: 0.19, alpha: 1)
  static let blue = UIColor(red: 0.11, green: 0.40, blue: 0.75, alpha: 1)
  static let accent = UIColor(red: 0.85, green: 0.28, blue: 0.06, alpha: 1)
  static let paper = UIColor(red: 0.98, green: 0.97, blue: 0.95, alpha: 1)

  func draw(index: Int, image: CGImage?, in ctx: CGContext) {
    let size = layout.pageSize
    UIColor.white.setFill()
    ctx.fill(CGRect(origin: .zero, size: size))
    if index == 0 {
      drawCover(image: image, ctx: ctx)
      return
    }
    switch layout.template {
    case "fullbleed": drawFullbleed(month: index, image: image, ctx: ctx)
    case "polaroid": drawPolaroid(month: index, image: image, ctx: ctx)
    default: drawMinimal(month: index, image: image, ctx: ctx)
    }
  }

  // MARK: 템플릿

  private func drawCover(image: CGImage?, ctx: CGContext) {
    let frame = layout.photoFrame(cover: true)
    drawPhoto(image, crop: layout.project.cover.crop, frame: frame, ctx: ctx)
    // 아래쪽을 어둡게 해 제목이 읽히게
    let full = CGRect(origin: .zero, size: layout.pageSize)
    let gradientRect = CGRect(x: 0, y: full.height * 0.55, width: full.width, height: full.height * 0.45)
    if let g = CGGradient(
      colorsSpace: CGColorSpaceCreateDeviceRGB(),
      colors: [UIColor(white: 0, alpha: 0).cgColor, UIColor(white: 0, alpha: 0.55).cgColor] as CFArray,
      locations: [0, 1]
    ) {
      ctx.saveGState()
      ctx.clip(to: gradientRect)
      ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: gradientRect.minY), end: CGPoint(x: 0, y: gradientRect.maxY), options: [])
      ctx.restoreGState()
    }
    let safe = layout.safeRect
    let unit = min(safe.width, safe.height)
    let year = "\(layout.project.calendarYear)"
    let title = (layout.project.title?.isEmpty == false ? layout.project.title! : nil)
      ?? layout.project.subject?.name.flatMap { $0.isEmpty ? nil : "\($0)의 한 해" }
      ?? "한 해"
    let yearFont = fonts.bold(unit * 0.16)
    let titleFont = fonts.bold(unit * 0.075)
    let yearH = yearFont.lineHeight
    let titleH = titleFont.lineHeight * 2.2
    text(title, in: CGRect(x: safe.minX, y: safe.maxY - yearH - titleH, width: safe.width, height: titleH),
         font: titleFont, color: .white, lines: 2, align: .left, bottom: true)
    text(year, in: CGRect(x: safe.minX, y: safe.maxY - yearH, width: safe.width, height: yearH),
         font: yearFont, color: .white, align: .left)
  }

  private func drawMinimal(month: Int, image: CGImage?, ctx: CGContext) {
    let frame = layout.photoFrame(cover: false)
    drawPhoto(image, crop: layout.project.photo(at: month).crop, frame: frame, ctx: ctx)
    let safe = layout.safeRect
    let gap = layout.mm(6)
    let area: CGRect
    if layout.landscape {
      area = CGRect(x: frame.maxX + gap, y: safe.minY, width: safe.maxX - frame.maxX - gap, height: safe.height)
    } else {
      area = CGRect(x: safe.minX, y: frame.maxY + gap, width: safe.width, height: safe.maxY - frame.maxY - gap)
    }
    drawCalendar(month: month, in: area, ctx: ctx)
  }

  private func drawFullbleed(month: Int, image: CGImage?, ctx: CGContext) {
    let frame = layout.photoFrame(cover: false)
    drawPhoto(image, crop: layout.project.photo(at: month).crop, frame: frame, ctx: ctx)
    let safe = layout.safeRect
    let panel: CGRect
    if layout.landscape {
      panel = CGRect(x: safe.midX + layout.mm(4), y: safe.minY, width: safe.width / 2 - layout.mm(4), height: safe.height)
    } else {
      let h = safe.height * 0.42
      panel = CGRect(x: safe.minX, y: safe.maxY - h, width: safe.width, height: h)
    }
    let path = UIBezierPath(roundedRect: panel, cornerRadius: layout.mm(3))
    UIColor(white: 1, alpha: 0.9).setFill()
    path.fill()
    drawCalendar(month: month, in: panel.insetBy(dx: layout.mm(4), dy: layout.mm(4)), ctx: ctx)
  }

  private func drawPolaroid(month: Int, image: CGImage?, ctx: CGContext) {
    Self.paper.setFill()
    ctx.fill(CGRect(origin: .zero, size: layout.pageSize))
    let frame = layout.photoFrame(cover: false)
    let border = layout.mm(4)
    let memo = layout.project.months.first { $0.month == month }?.memo ?? ""
    let memoH = layout.mm(12)
    let card = CGRect(x: frame.minX - border, y: frame.minY - border, width: frame.width + border * 2, height: frame.height + border + memoH)
    ctx.saveGState()
    ctx.setShadow(offset: CGSize(width: 0, height: layout.mm(0.8)), blur: layout.mm(2.5), color: UIColor(white: 0, alpha: 0.18).cgColor)
    UIColor.white.setFill()
    ctx.fill(card)
    ctx.restoreGState()
    drawPhoto(image, crop: layout.project.photo(at: month).crop, frame: frame, ctx: ctx, extendToBleed: false)
    if !memo.isEmpty {
      text(memo, in: CGRect(x: frame.minX, y: frame.maxY + layout.mm(2), width: frame.width, height: memoH - layout.mm(3)),
           font: fonts.memo(layout.mm(5)), color: Self.quiet, align: .center)
    }
    let safe = layout.safeRect
    let gap = layout.mm(7)
    let area: CGRect
    if layout.landscape {
      area = CGRect(x: card.maxX + gap, y: safe.minY, width: safe.maxX - card.maxX - gap, height: safe.height)
    } else {
      area = CGRect(x: safe.minX, y: card.maxY + gap, width: safe.width, height: safe.maxY - card.maxY - gap)
    }
    drawCalendar(month: month, in: area, ctx: ctx)
  }

  // MARK: 사진

  /// crop 영역을 frame에 aspect fill로 그리고, 가능하면 종이 끝 변은 재단 여백까지 이어 그린다
  private func drawPhoto(_ image: CGImage?, crop: [Double], frame: CGRect, ctx: CGContext, extendToBleed: Bool = true) {
    let target = extendToBleed ? layout.photoBleedRect(frame) : frame
    guard let image else {
      UIColor(white: 0.93, alpha: 1).setFill()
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
    ctx.saveGState()
    ctx.clip(to: target)
    UIImage(cgImage: cropped).draw(in: target)
    ctx.restoreGState()
  }

  // MARK: 달력

  private static let monthNames = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"]

  private func drawCalendar(month: Int, in area: CGRect, ctx: CGContext) {
    guard area.width > 20, area.height > 20 else { return }
    let year = layout.project.calendarYear
    let mondayFirst = layout.project.weekStart == "mon"
    let unit = min(area.width / 7, area.height / 8)

    // 머리: 큰 월 숫자 + 영문 이름·연도
    let headerH = unit * 1.5
    let numFont = fonts.bold(headerH * 0.85)
    let num = "\(month)" as NSString
    let numW = num.size(withAttributes: [.font: numFont]).width
    text("\(month)", in: CGRect(x: area.minX, y: area.minY, width: numW + 2, height: headerH), font: numFont, color: PageDrawer.ink)
    text("\(Self.monthNames[month - 1])  \(year)",
         in: CGRect(x: area.minX + numW + unit * 0.3, y: area.minY + headerH - unit * 0.65, width: area.width - numW, height: unit * 0.6),
         font: fonts.regular(unit * 0.32), color: PageDrawer.quiet)

    // 요일
    let labels = mondayFirst ? ["월", "화", "수", "목", "금", "토", "일"] : ["일", "월", "화", "수", "목", "금", "토"]
    let colW = area.width / 7
    let weekY = area.minY + headerH + unit * 0.25
    let weekH = unit * 0.5
    for (i, l) in labels.enumerated() {
      let color = l == "일" ? PageDrawer.red : l == "토" ? PageDrawer.blue : PageDrawer.quiet
      text(l, in: CGRect(x: area.minX + colW * CGFloat(i), y: weekY, width: colW, height: weekH),
           font: fonts.regular(unit * 0.28), color: color, align: .center)
    }
    ctx.setStrokeColor(UIColor(white: 0.85, alpha: 1).cgColor)
    ctx.setLineWidth(0.5)
    ctx.move(to: CGPoint(x: area.minX, y: weekY + weekH))
    ctx.addLine(to: CGPoint(x: area.maxX, y: weekY + weekH))
    ctx.strokePath()

    // 날짜
    let cal = CalendarRules.calendar // Asia/Seoul, Ranker와 같은 기준
    guard let first = cal.date(from: DateComponents(year: year, month: month, day: 1)),
          let days = cal.range(of: .day, in: .month, for: first)?.count else { return }
    let weekday = cal.component(.weekday, from: first) // 1 = 일요일
    let offset = mondayFirst ? (weekday + 5) % 7 : weekday - 1
    let rows = Int(ceil(Double(offset + days) / 7))
    let gridY = weekY + weekH + unit * 0.15
    let rowH = (area.maxY - gridY) / CGFloat(rows)

    let holidays = Dictionary((layout.project.holidays ?? []).map { ($0.date, $0.label) }, uniquingKeysWith: { a, _ in a })
    let events = Dictionary(grouping: layout.project.events ?? [], by: { $0.date }).mapValues { $0.map(\.label).joined(separator: ", ") }
    let dayFont = fonts.medium(min(rowH * 0.36, unit * 0.42))
    let smallFont = fonts.regular(min(rowH * 0.17, unit * 0.2))

    for d in 1...days {
      let idx = offset + d - 1
      let col = idx % 7, row = idx / 7
      let cell = CGRect(x: area.minX + colW * CGFloat(col), y: gridY + rowH * CGFloat(row), width: colW, height: rowH)
      let key = String(format: "%04d-%02d-%02d", year, month, d)
      let isSunday = mondayFirst ? col == 6 : col == 0
      let isSaturday = mondayFirst ? col == 5 : col == 6
      let holiday = holidays[key]
      let color = (isSunday || holiday != nil) ? PageDrawer.red : isSaturday ? PageDrawer.blue : PageDrawer.ink
      let pad = colW * 0.08
      text("\(d)", in: CGRect(x: cell.minX + pad, y: cell.minY + pad * 0.5, width: cell.width - pad * 2, height: dayFont.lineHeight),
           font: dayFont, color: color, align: .left)
      var labelY = cell.minY + pad * 0.5 + dayFont.lineHeight
      // 칸을 넘는 이름은 말줄임
      if let h = holiday {
        text(h, in: CGRect(x: cell.minX + pad, y: labelY, width: cell.width - pad * 2, height: smallFont.lineHeight),
             font: smallFont, color: PageDrawer.red, align: .left)
        labelY += smallFont.lineHeight
      }
      if let e = events[key], labelY + smallFont.lineHeight <= cell.maxY {
        text(e, in: CGRect(x: cell.minX + pad, y: labelY, width: cell.width - pad * 2, height: smallFont.lineHeight),
             font: smallFont, color: PageDrawer.accent, align: .left)
      }
    }
  }

  // MARK: 글자

  private func text(
    _ s: String,
    in rect: CGRect,
    font: UIFont,
    color: UIColor,
    lines: Int = 1,
    align: NSTextAlignment = .left,
    bottom: Bool = false
  ) {
    let style = NSMutableParagraphStyle()
    style.alignment = align
    style.lineBreakMode = lines == 1 ? .byTruncatingTail : .byWordWrapping
    let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color, .paragraphStyle: style]
    let str = NSAttributedString(string: s, attributes: attrs)
    var r = rect
    if bottom {
      let h = str.boundingRect(with: CGSize(width: rect.width, height: rect.height), options: [.usesLineFragmentOrigin], context: nil).height
      r.origin.y = rect.maxY - ceil(h)
      r.size.height = ceil(h)
    }
    str.draw(with: r, options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine], context: nil)
  }
}

/// 글꼴 2종: 고딕(Apple SD 산돌고딕 Neo), 명조(나눔명조 → 애플명조 → 시스템 세리프)
struct Fonts {
  let serif: Bool

  func regular(_ size: CGFloat) -> UIFont { font(size, weight: .regular) }
  func medium(_ size: CGFloat) -> UIFont { font(size, weight: .medium) }
  func bold(_ size: CGFloat) -> UIFont { font(size, weight: .bold) }
  func memo(_ size: CGFloat) -> UIFont {
    UIFont(name: "NanumPen", size: size * 1.3) ?? font(size, weight: .regular)
  }

  private func font(_ size: CGFloat, weight: UIFont.Weight) -> UIFont {
    let names: [String]
    if serif {
      names = weight == .bold
        ? ["NanumMyeongjoExtraBold", "NanumMyeongjoBold", "AppleMyungjo"]
        : ["NanumMyeongjo", "AppleMyungjo"]
    } else {
      switch weight {
      case .bold: names = ["AppleSDGothicNeo-Bold"]
      case .medium: names = ["AppleSDGothicNeo-Medium"]
      default: names = ["AppleSDGothicNeo-Regular"]
      }
    }
    for n in names {
      if let f = UIFont(name: n, size: size) { return f }
    }
    let base = UIFont.systemFont(ofSize: size, weight: weight)
    if serif, let d = base.fontDescriptor.withDesign(.serif) {
      return UIFont(descriptor: d, size: size)
    }
    return base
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

  static let pageCount = 13

  /// 300dpi 인쇄용 PDF. 페이지마다 원본을 필요한 크기로만 풀어 그리고 바로 놓아 메모리를 아낀다.
  static func renderPdf(
    project: RenderProject,
    page: RenderProject.Page,
    progress: (Int, Int) -> Void,
    isCancelled: () -> Bool
  ) async throws -> [String: Any] {
    let layout = Layout(project: project, page: page)
    let drawer = PageDrawer(layout: layout)
    var warnings: [String] = []

    // 원본을 먼저 모두 받아 둔다(이미 받았으면 캐시). PDF 그리기는 동기라 그 안에서 기다릴 수 없다.
    var files: [Int: (URL, PHAsset)] = [:]
    for i in 0..<pageCount {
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
      let dpi = layout.effectiveDpi(frame: layout.photoFrame(cover: i == 0), crop: crop, asset: asset)
      if dpi < 150 {
        warnings.append("\(label(i)): 해상도가 많이 낮아요 (\(dpi)dpi)")
      } else if dpi < 250 {
        warnings.append("\(label(i)): 해상도가 조금 낮아요 (\(dpi)dpi)")
      }
    }

    let name = fileName(project)
    let url = exportsDirectory.appendingPathComponent(name)
    try? FileManager.default.removeItem(at: url)
    let bounds = CGRect(origin: .zero, size: layout.pageSize)
    let format = UIGraphicsPDFRendererFormat()
    format.documentInfo = [
      kCGPDFContextTitle as String: project.title ?? "\(project.calendarYear) 달력",
      kCGPDFContextCreator as String: "한해달력",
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
          drawer.draw(index: i, image: image, in: ctx.cgContext)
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

  /// 미리보기 PNG(가로 약 1000px). 썸네일 해상도의 사진으로 같은 레이아웃을 그린다.
  static func renderPreview(project: RenderProject, index: Int) async throws -> String {
    let layout = Layout(project: project, page: project.page)
    let drawer = PageDrawer(layout: layout)
    var image: CGImage?
    if let id = project.photo(at: index).assetId, let asset = PhotoLoader.asset(id) {
      image = await PhotoLoader.image(asset, side: 1400, network: true)
    }
    let size = layout.pageSize
    let scale = 1000 / size.width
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

  private static func fileName(_ p: RenderProject) -> String {
    let base = (p.title?.isEmpty == false ? p.title! : "\(p.calendarYear) 달력")
      .components(separatedBy: CharacterSet(charactersIn: "/\\?%*|\"<>:"))
      .joined()
    return "\(base) (\(p.page.preset)).pdf"
  }
}
