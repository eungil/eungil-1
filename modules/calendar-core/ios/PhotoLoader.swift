import Foundation
import CoreGraphics
import ExpoModulesCore
import ImageIO
@preconcurrency import Photos
import UIKit

final class ICloudDownloadFailedException: GenericException<String> {
  override var reason: String { "ICLOUD_DOWNLOAD_FAILED: could not download the original of \(param)" }
}

/// PhotoKit에서 이미지를 꺼내는 곳. 원본은 이 모듈의 캐시 폴더에만 둔다.
enum PhotoLoader {
  static let manager = PHImageManager.default()

  static func asset(_ id: String) -> PHAsset? {
    PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil).firstObject
  }

  static func modified(_ asset: PHAsset) -> Double {
    (asset.modificationDate ?? asset.creationDate ?? Date(timeIntervalSince1970: 0)).timeIntervalSince1970
  }

  /// 긴 변이 side 이하인 바로 선 이미지. 분석용은 network false(기기에 있는 썸네일만).
  static func image(_ asset: PHAsset, side: CGFloat, network: Bool) async -> CGImage? {
    let options = PHImageRequestOptions()
    options.deliveryMode = .highQualityFormat
    options.resizeMode = .fast
    options.isNetworkAccessAllowed = network
    options.version = .current
    let image: UIImage? = await withCheckedContinuation { cont in
      manager.requestImage(
        for: asset,
        targetSize: CGSize(width: side, height: side),
        contentMode: .aspectFit,
        options: options
      ) { image, _ in
        cont.resume(returning: image)
      }
    }
    return image.flatMap(upright)
  }

  /// UIImage의 회전 정보를 픽셀에 반영한 CGImage
  static func upright(_ image: UIImage) -> CGImage? {
    if image.imageOrientation == .up, let cg = image.cgImage { return cg }
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let size = CGSize(width: image.size.width * image.scale, height: image.size.height * image.scale)
    return UIGraphicsImageRenderer(size: size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: size))
    }.cgImage
  }

  // MARK: 원본

  static var originalsDirectory: URL {
    let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("CalendarCore/originals", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  static func originalURL(_ asset: PHAsset) -> URL {
    let safe = asset.localIdentifier.replacingOccurrences(of: "/", with: "_")
    return originalsDirectory.appendingPathComponent("\(safe)-\(Int(modified(asset))).img")
  }

  /// 편집이 반영된 원본 파일을 캐시에 받아 둔다. iCloud에만 있으면 내려받는다.
  static func prepareOriginal(_ asset: PHAsset) async throws -> URL {
    let url = originalURL(asset)
    if FileManager.default.fileExists(atPath: url.path) { return url }

    let options = PHImageRequestOptions()
    options.deliveryMode = .highQualityFormat
    options.isNetworkAccessAllowed = true
    options.version = .current
    let data: Data? = await withCheckedContinuation { cont in
      manager.requestImageDataAndOrientation(for: asset, options: options) { data, _, _, _ in
        cont.resume(returning: data)
      }
    }
    guard let data else { throw ICloudDownloadFailedException(asset.localIdentifier) }
    try data.write(to: url, options: .atomic)
    return url
  }

  /// 원본 파일에서 긴 변 maxPixel 이하로 줄여 읽는다. EXIF 회전을 반영한다.
  /// 전체 해상도로 풀지 않아 메모리를 아낀다.
  static func decode(_ url: URL, maxPixel: Int) -> CGImage? {
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    let opts: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: max(64, maxPixel),
      kCGImageSourceShouldCacheImmediately: true,
    ]
    return CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary)
  }

  /// 오래된 원본 캐시를 정리한다(7일)
  static func pruneOriginals() {
    let fm = FileManager.default
    let limit = Date().addingTimeInterval(-7 * 24 * 3600)
    guard let files = try? fm.contentsOfDirectory(at: originalsDirectory, includingPropertiesForKeys: [.contentModificationDateKey]) else {
      return
    }
    for f in files {
      let date = (try? f.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? Date()
      if date < limit { try? fm.removeItem(at: f) }
    }
  }
}
