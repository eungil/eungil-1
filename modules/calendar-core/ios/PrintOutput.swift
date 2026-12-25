import UIKit
import CoreText
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

/// 인쇄 색 (CMYK, 0~1). PDF의 벡터 색은 전부 DeviceCMYK(genericCMYK)로 칠한다.
/// 검정 글자는 K100만 쓴다(리치 블랙 금지, 레드프린팅 "선명한 텍스트" 규칙).
struct PrintInk {
  let c: CGFloat, m: CGFloat, y: CGFloat, k: CGFloat

  static let white = PrintInk(c: 0, m: 0, y: 0, k: 0)

  var cg: CGColor {
    CGColor(colorSpace: CGColorSpace(name: CGColorSpace.genericCMYK)!, components: [c, m, y, k, 1])
      ?? CGColor(gray: 0, alpha: 1)
  }
}

/// 글자 아웃라인 그리기. 폰트 리소스를 PDF에 남기지 않도록 CTFontCreatePathForGlyph로 글리프 경로를 만들어 채운다.
/// 정렬, 줄바꿈, 말줄임은 CoreText로 처리한다.
enum GlyphText {
  static func draw(
    _ s: String,
    in rect: CGRect,
    font: UIFont,
    ink: PrintInk,
    ctx: CGContext,
    lines: Int = 1,
    align: NSTextAlignment = .left,
    bottom: Bool = false,
    lineMultiple: CGFloat = 1
  ) {
    let ctFont = CTFontCreateWithName(font.fontName as CFString, font.pointSize, nil)
    if lines == 1 {
      drawSingle(s, rect: rect, ctFont: ctFont, align: align, ink: ink, ctx: ctx)
    } else {
      drawMulti(s, rect: rect, ctFont: ctFont, bottom: bottom, lineMultiple: lineMultiple, ink: ink, ctx: ctx)
    }
  }

  private static func attrs(_ ctFont: CTFont) -> [NSAttributedString.Key: Any] {
    [NSAttributedString.Key(kCTFontAttributeName as String): ctFont]
  }

  /// 한 줄. 넘치면 끝에 말줄임(…)을 넣는다(NSString의 byTruncatingTail과 같은 동작)
  private static func drawSingle(_ s: String, rect: CGRect, ctFont: CTFont, align: NSTextAlignment, ink: PrintInk, ctx: CGContext) {
    let a = attrs(ctFont)
    var line = CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: a))
    var w = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
    if w > rect.width {
      let ell = CTLineCreateWithAttributedString(NSAttributedString(string: "\u{2026}", attributes: a))
      if let t = CTLineCreateTruncatedLine(line, Double(rect.width), .end, ell) {
        line = t
        w = CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
      }
    }
    let offset: CGFloat
    switch align {
    case .center: offset = (rect.width - w) / 2
    case .right: offset = rect.width - w
    default: offset = 0
    }
    fillLine(line, x: rect.minX + offset, baseline: rect.minY + CTFontGetAscent(ctFont), ink: ink, ctx: ctx)
  }

  /// 여러 줄. 가로는 왼쪽 정렬만 쓴다(제목). bottom이면 글 높이만큼 아래 끝에 맞춘다.
  private static func drawMulti(_ s: String, rect: CGRect, ctFont: CTFont, bottom: Bool, lineMultiple: CGFloat, ink: PrintInk, ctx: CGContext) {
    let style = NSMutableParagraphStyle()
    style.alignment = .left
    style.lineBreakMode = .byWordWrapping
    style.lineHeightMultiple = lineMultiple
    var a = attrs(ctFont)
    a[.paragraphStyle] = style
    let str = NSAttributedString(string: s, attributes: a)
    let fs = CTFramesetterCreateWithAttributedString(str)
    var r = rect
    if bottom {
      let size = CTFramesetterSuggestFrameSizeWithConstraints(fs, CFRangeMake(0, str.length), nil, rect.size, nil)
      let h = ceil(size.height)
      r = CGRect(x: rect.minX, y: rect.maxY - h, width: rect.width, height: h)
    }
    let frame = CTFramesetterCreateFrame(fs, CFRangeMake(0, 0), CGPath(rect: CGRect(x: 0, y: 0, width: r.width, height: r.height), transform: nil), nil)
    let lines = CTFrameGetLines(frame) as! [CTLine]
    var origins = [CGPoint](repeating: .zero, count: lines.count)
    CTFrameGetLineOrigins(frame, CFRangeMake(0, 0), &origins)
    let visible = CTFrameGetVisibleStringRange(frame)
    let truncated = visible.location + visible.length < str.length
    for (i, original) in lines.enumerated() {
      var line = original
      if truncated && i == lines.count - 1 {
        let ell = CTLineCreateWithAttributedString(NSAttributedString(string: "\u{2026}", attributes: a))
        if let t = CTLineCreateTruncatedLine(line, Double(r.width), .end, ell) { line = t }
      }
      fillLine(line, x: r.minX + origins[i].x, baseline: r.minY + r.height - origins[i].y, ink: ink, ctx: ctx)
    }
  }

  /// 줄의 모든 런 글리프를 한 경로로 모아 채운다. 글리프 경로는 글꼴 좌표(y 위쪽)이므로 y를 뒤집어 놓는다.
  private static func fillLine(_ line: CTLine, x: CGFloat, baseline: CGFloat, ink: PrintInk, ctx: CGContext) {
    let path = CGMutablePath()
    for run in CTLineGetGlyphRuns(line) as! [CTRun] {
      let n = CTRunGetGlyphCount(run)
      guard n > 0 else { continue }
      var glyphs = [CGGlyph](repeating: 0, count: n)
      var pos = [CGPoint](repeating: .zero, count: n)
      CTRunGetGlyphs(run, CFRangeMake(0, n), &glyphs)
      CTRunGetPositions(run, CFRangeMake(0, n), &pos)
      let runAttrs = CTRunGetAttributes(run) as NSDictionary
      let f = runAttrs[kCTFontAttributeName as String] as! CTFont
      for i in 0..<n {
        guard let gp = CTFontCreatePathForGlyph(f, glyphs[i], nil) else { continue }
        path.addPath(gp, transform: CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: x + pos[i].x, ty: baseline))
      }
    }
    ctx.saveGState()
    ctx.setFillColor(ink.cg)
    ctx.addPath(path)
    ctx.fillPath()
    ctx.restoreGState()
  }
}

/// 사진을 CMYK 비트맵으로 바꾸고, 그릴 때 위아래가 뒤집히지 않게 맞춘다.
/// 변환은 CoreGraphics(ColorSync)에 맡긴다. sRGB 이미지를 genericCMYK 비트맵 컨텍스트에 그리면 ICC 기준으로 바뀐다.
enum PrintImage {
  /// size를 주면 그 픽셀 크기로 줄여서 CMYK로 만든다(300dpi 칸 크기). 원본 해상도 CMYK 사본을 만들지 않으려고 쓴다.
  static func cmyk(_ src: CGImage, size: CGSize? = nil) -> CGImage? {
    let w = max(1, Int((size?.width ?? CGFloat(src.width)).rounded()))
    let h = max(1, Int((size?.height ?? CGFloat(src.height)).rounded()))
    guard let space = CGColorSpace(name: CGColorSpace.genericCMYK),
          let ctx = CGContext(
            data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
            space: space, bitmapInfo: CGImageAlphaInfo.none.rawValue
          ) else { return nil }
    ctx.interpolationQuality = .high
    ctx.draw(src, in: CGRect(x: 0, y: 0, width: CGFloat(w), height: CGFloat(h)))
    return ctx.makeImage()
  }

  /// CMYK 비트맵을 JPEG(DCT, 품질 0.9)로 압축한 뒤 다시 CGImage로 만든다. 그리면 PDF가 DCTDecode 데이터를 그대로 넣는다.
  /// 색 공간은 genericCMYK로 남는다. ImageIO가 쓴 Adobe 마커 JPEG는 Quartz가 PDF에 /Decode [1 0 1 0 1 0 1 0]을 붙여 되돌린다.
  /// 실패하면 nil, 호출부는 원래 CMYK 비트맵을 그대로 쓴다.
  static func jpeg(_ cmyk: CGImage, quality: CGFloat = 0.9) -> CGImage? {
    let data = NSMutableData()
    guard let dest = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(dest, cmyk, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    guard CGImageDestinationFinalize(dest),
          let provider = CGDataProvider(data: data as Data as CFData),
          let out = CGImage(jpegDataProviderSource: provider, decode: nil, shouldInterpolate: true, intent: .defaultIntent),
          out.colorSpace?.model == .cmyk else { return nil }
    return out
  }

  /// UIKit 뒤집힌 좌표계에서 이미지를 r 칸에 바르게 그린다
  static func draw(_ img: CGImage, in r: CGRect, ctx: CGContext) {
    ctx.saveGState()
    ctx.translateBy(x: 0, y: 2 * r.midY)
    ctx.scaleBy(x: 1, y: -1)
    ctx.draw(img, in: r)
    ctx.restoreGState()
  }
}
