import Foundation
import CoreGraphics
@preconcurrency import Photos
import Vision

/// 썸네일 한 장을 Vision으로 분석한다: 얼굴, 얼굴 촬영 품질, 개·고양이, 얼굴·동물 특징 벡터,
/// 선명도·노출, iOS 18이면 미적 점수. 결과는 AnalysisStore에 캐시한다.
enum Analyzer {
  static let thumbSide: CGFloat = 512
  /// 특징 벡터를 만드는 최소 얼굴 너비(사진 대비). 이보다 작으면 사람 구분이 어렵다
  static let minFaceForPrint: Float = 0.06
  /// 가족 사진은 사람이 많아서 6명까지 특징 벡터를 만든다(크기 순)
  static let maxPrintedFaces = 6
  /// 얼굴 특징 벡터의 여유 영역(얼굴 너비 대비). 넓으면 배경과 옷이 섞여 같은 사람끼리도 멀어지고, 다른 사람끼리도 가까워진다
  static let faceMargin: Float = 0.12

  /// 캐시에 있으면 캐시, 없으면 분석. 썸네일을 못 얻으면 nil.
  static func analysis(for asset: PHAsset) async -> Analysis? {
    let mod = PhotoLoader.modified(asset)
    if let cached = AnalysisStore.shared.analysis(for: asset.localIdentifier, modified: mod) {
      return cached
    }
    guard let image = await PhotoLoader.image(asset, side: thumbSide, network: false) else { return nil }
    guard let result = await analyze(image) else { return nil }
    AnalysisStore.shared.save(result, for: asset.localIdentifier, modified: mod)
    return result
  }

  /// Vision과 ImageIO 호출은 자동 해제 풀 안에서 끝낸다. 대량 루프에서 임시 객체가 쌓이지 않게 한다.
  /// iOS 18 미적 점수만 await가 필요해서 풀 밖에서 따로 부른다.
  static func analyze(_ image: CGImage) async -> Analysis? {
    guard var result = autoreleasepool(invoking: { analyzeSync(image) }) else { return nil }
    if #available(iOS 18.0, *) {
      if let obs = try? await CalculateImageAestheticsScoresRequest().perform(on: image) {
        result.aesthetic = (obs.overallScore + 1) / 2
        result.utility = obs.isUtility
      }
    }
    return result
  }

  private static func analyzeSync(_ image: CGImage) -> Analysis? {
    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    let faceReq = VNDetectFaceRectanglesRequest()
    let animalReq = VNRecognizeAnimalsRequest()
    do {
      try handler.perform([faceReq, animalReq])
    } catch {
      return nil
    }
    let faceObs = (faceReq.results ?? []).sorted { $0.boundingBox.width > $1.boundingBox.width }

    // 얼굴 촬영 품질은 검출된 얼굴을 넘겨 따로 계산한다
    var qualities: [Float] = Array(repeating: 0.5, count: faceObs.count)
    if !faceObs.isEmpty {
      let q = VNDetectFaceCaptureQualityRequest()
      q.inputFaceObservations = faceObs
      if (try? handler.perform([q])) != nil, let res = q.results {
        for (i, f) in res.enumerated() where i < qualities.count {
          qualities[i] = f.faceCaptureQuality ?? 0.5
        }
      }
    }

    var faces: [FaceInfo] = []
    for (i, f) in faceObs.enumerated() {
      let box = topLeft(f.boundingBox)
      var print = Data()
      if i < maxPrintedFaces, box[2] >= minFaceForPrint {
        print = featurePrint(of: image, box: box, margin: faceMargin)
      }
      faces.append(FaceInfo(box: box, quality: qualities[i], print: print))
    }

    var animals: [AnimalInfo] = []
    for a in (animalReq.results ?? []).prefix(3) {
      guard let label = a.labels.first?.identifier else { continue }
      let box = topLeft(a.boundingBox)
      animals.append(AnimalInfo(box: box, label: label, print: featurePrint(of: image, box: box, margin: 0.05)))
    }

    let (sharp, expo, tiny) = pixelStats(image)
    return Analysis(
      faceCount: faceObs.count,
      faces: faces,
      animals: animals,
      sharpness: sharp,
      exposure: expo,
      aesthetic: nil,
      utility: false,
      tiny: tiny
    )
  }

  /// Vision 좌표(왼쪽 아래 원점) → 왼쪽 위 원점 [x, y, w, h]
  static func topLeft(_ r: CGRect) -> [Float] {
    [Float(r.minX), Float(1 - r.maxY), Float(r.width), Float(r.height)]
  }

  /// box 영역(여유 margin 포함)을 잘라 특징 벡터를 만든다. 실패하면 빈 Data
  static func featurePrint(of image: CGImage, box: [Float], margin: Float) -> Data {
    let w = CGFloat(image.width), h = CGFloat(image.height)
    let mx = CGFloat(box[2] * margin), my = CGFloat(box[3] * margin)
    var rect = CGRect(
      x: (CGFloat(box[0]) - mx) * w,
      y: (CGFloat(box[1]) - my) * h,
      width: (CGFloat(box[2]) + mx * 2) * w,
      height: (CGFloat(box[3]) + my * 2) * h
    ).integral
    rect = rect.intersection(CGRect(x: 0, y: 0, width: w, height: h))
    guard rect.width >= 16, rect.height >= 16, let crop = image.cropping(to: rect) else { return Data() }
    let req = VNGenerateImageFeaturePrintRequest()
    req.imageCropAndScaleOption = .scaleFill
    guard (try? VNImageRequestHandler(cgImage: crop, options: [:]).perform([req])) != nil,
          let obs = req.results?.first else {
      return Data()
    }
    return Vec.data(Vec.normalized(floats(of: obs)))
  }

  static func floats(of obs: VNFeaturePrintObservation) -> [Float] {
    let n = obs.elementCount
    switch obs.elementType {
    case .float:
      return obs.data.withUnsafeBytes { Array($0.bindMemory(to: Float.self).prefix(n)) }
    case .double:
      return obs.data.withUnsafeBytes { $0.bindMemory(to: Double.self).prefix(n).map { Float($0) } }
    default:
      return []
    }
  }

  /// 128px 흑백으로 줄여 선명도(라플라시안 분산)·노출(평균 밝기)과 16x16 축소본을 만든다
  static func pixelStats(_ image: CGImage) -> (Float, Float, Data) {
    let gray = grayscale(image, width: 128, height: 128)
    var sharp: Float = 0.5
    var expo: Float = 0.5
    if let g = gray {
      let n = 128
      var sum: Float = 0
      var lapSum: Float = 0
      var lapSq: Float = 0
      var count: Float = 0
      for y in 0..<n {
        for x in 0..<n {
          sum += Float(g[y * n + x])
        }
      }
      for y in 1..<(n - 1) {
        for x in 1..<(n - 1) {
          let c = Float(g[y * n + x]) * 4
          let lap = c - Float(g[(y - 1) * n + x]) - Float(g[(y + 1) * n + x]) - Float(g[y * n + x - 1]) - Float(g[y * n + x + 1])
          lapSum += lap
          lapSq += lap * lap
          count += 1
        }
      }
      let mean = lapSum / count
      let variance = lapSq / count - mean * mean
      // 128px 기준 경험값: 흐린 사진 < 100, 선명한 사진 > 500
      sharp = min(1, max(0, variance / 600))
      let brightness = sum / Float(n * n) / 255
      expo = max(0, 1 - abs(brightness - 0.5) * 1.6)
    }
    let tiny = grayscale(image, width: 16, height: 16).map { Data($0) } ?? Data()
    return (sharp, expo, tiny)
  }

  static func grayscale(_ image: CGImage, width: Int, height: Int) -> [UInt8]? {
    var pixels = [UInt8](repeating: 0, count: width * height)
    let ok = pixels.withUnsafeMutableBytes { buf -> Bool in
      guard let ctx = CGContext(
        data: buf.baseAddress,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: width,
        space: CGColorSpaceCreateDeviceGray(),
        bitmapInfo: CGImageAlphaInfo.none.rawValue
      ) else { return false }
      ctx.interpolationQuality = .medium
      ctx.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
      return true
    }
    return ok ? pixels : nil
  }

  /// 두 16x16 축소본의 평균 밝기 차(0~1). 0.06 미만이면 거의 같은 장면
  static func tinyDistance(_ a: Data, _ b: Data) -> Float {
    guard a.count == b.count, !a.isEmpty else { return 1 }
    var sum = 0
    for i in 0..<a.count { sum += abs(Int(a[i]) - Int(b[i])) }
    return Float(sum) / Float(a.count) / 255
  }
}
