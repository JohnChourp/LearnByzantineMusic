import CryptoKit
import FileProvider
import Foundation
import ImageIO
import PDFKit

/// Why a PDF did not open; the names are Android's (`LecternPdfRules.kt`), and each has its own sentence on the page.
enum LecternOpenFailure: String, Error {
    case noAccess = "NO_ACCESS"
    case notFound = "NOT_FOUND"
    case passwordProtected = "PASSWORD_PROTECTED"
    case damaged = "DAMAGED"
    case unreadable = "UNREADABLE"

    /// A failure while getting at the file's bytes. A file deleted for good is told by Files in its own words.
    static func whileReading(_ error: Error) -> LecternOpenFailure {
        if (error as? NSFileProviderError)?.code == .noSuchItem { return .notFound }
        switch (error as? CocoaError)?.code {
        case .fileNoSuchFile, .fileReadNoSuchFile: return .notFound
        case .fileReadNoPermission: return .noAccess
        default: return .unreadable
        }
    }
}

/// How big a page is drawn: the rule of Android's `LecternRenderSize`, 4 megapixels at most.
enum LecternRenderSize {
    static let maxPixels = 4_000_000.0

    static func forPage(width pageWidth: Double, height pageHeight: Double, targetWidth: Int) -> (width: Int, height: Int) {
        let width = Double(max(targetWidth, 1))
        let height = width * (pageWidth > 0 && pageHeight > 0 ? pageHeight / pageWidth : 1)
        let scale = width * height > maxPixels ? (maxPixels / (width * height)).squareRoot() : 1
        return (max(Int(width * scale), 1), max(Int(height * scale), 1))
    }
}

/// One PDF open in the lectern on the iPhone (ClickUp 1amndjntq9e, PR 3), as Android's `LecternDocument.kt`, over the
/// system's PDFKit, which also draws the notes the user has put on a page. Each page is drawn into a JPEG in
/// [directory], which the WebView loads; the last few stay.
///
/// The PDF is read from a copy in [directory], so its access ends as soon as it is open, and a file that Files moves,
/// deletes or takes back to iCloud does not go from under the reader. On the phone's own disk the copy is a clone,
/// which takes no room.
///
/// Every call comes from this document's own queue (`LecternPdfPlugin.swift`).
final class LecternPdf {
    /// The page on the screen and its neighbours, at two widths.
    private static let keptPages = 6
    private static let jpegQuality = 0.92

    let sha256Hex: String
    let pageCount: Int
    private let document: PDFDocument
    private let directory: URL
    /// The images on the disk, the last asked for at the end.
    private var drawn: [URL] = []

    private init(document: PDFDocument, sha256Hex: String, directory: URL) {
        self.document = document
        self.sha256Hex = sha256Hex
        self.directory = directory
        pageCount = document.pageCount
    }

    /// Opens [source]; throws a `LecternOpenFailure`. [directory] is this PDF's alone.
    static func open(_ source: URL, directory: URL) throws -> LecternPdf {
        do {
            let copy = directory.appendingPathComponent("copy.pdf")
            do {
                try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
                try copyCoordinated(source, to: copy)
            } catch {
                throw LecternOpenFailure.whileReading(error)
            }
            guard let sha = sha256(of: copy) else { throw LecternOpenFailure.unreadable }
            guard let document = PDFDocument(url: copy) else { throw LecternOpenFailure.damaged }
            guard !document.isLocked else { throw LecternOpenFailure.passwordProtected }
            guard document.pageCount > 0 else { throw LecternOpenFailure.damaged }
            return LecternPdf(document: document, sha256Hex: sha, directory: directory)
        } catch {
            try? FileManager.default.removeItem(at: directory)
            throw error
        }
    }

    /// The image of page [pageIndex], [targetWidth] pixels wide on white, or nil when it cannot be drawn.
    func render(_ pageIndex: Int, targetWidth: Int) -> URL? {
        guard (0..<pageCount).contains(pageIndex) else { return nil }
        let file = directory.appendingPathComponent("page-\(pageIndex)-\(targetWidth).jpg")
        let there = drawn.contains(file) && FileManager.default.fileExists(atPath: file.path)
        guard there || autoreleasepool(invoking: { draw(pageIndex, targetWidth, into: file) }) else { return nil }
        drawn.removeAll { $0 == file }
        drawn.append(file)
        while drawn.count > Self.keptPages { try? FileManager.default.removeItem(at: drawn.removeFirst()) }
        return file
    }

    func close() {
        try? FileManager.default.removeItem(at: directory)
    }

    private func draw(_ pageIndex: Int, _ targetWidth: Int, into file: URL) -> Bool {
        guard let page = document.page(at: pageIndex) else { return false }
        // The box is the page's own; a page turned on its side is shown turned.
        let box = page.bounds(for: .cropBox)
        let turned = page.rotation % 180 != 0
        let shown = turned ? CGSize(width: box.height, height: box.width) : box.size
        guard shown.width > 0, shown.height > 0 else { return false }
        let size = LecternRenderSize.forPage(width: shown.width, height: shown.height, targetWidth: targetWidth)
        guard let context = CGContext(
            data: nil, width: size.width, height: size.height, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        else { return false }
        // A page draws only what it paints: the paper is ours.
        context.setFillColor(CGColor(srgbRed: 1, green: 1, blue: 1, alpha: 1))
        context.fill(CGRect(x: 0, y: 0, width: size.width, height: size.height))
        context.interpolationQuality = .high
        context.scaleBy(x: CGFloat(size.width) / shown.width, y: CGFloat(size.height) / shown.height)
        page.draw(with: .cropBox, to: context)
        // Gone when the phone's cache was cleared while the PDF was open.
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        guard let image = context.makeImage(),
              let output = CGImageDestinationCreateWithURL(file as CFURL, "public.jpeg" as CFString, 1, nil)
        else { return false }
        CGImageDestinationAddImage(
            output, image, [kCGImageDestinationLossyCompressionQuality: Self.jpegQuality] as CFDictionary)
        return CGImageDestinationFinalize(output)
    }

    /// Coordinated: a file still in iCloud is brought down first.
    private static func copyCoordinated(_ source: URL, to copy: URL) throws {
        var refused: NSError?
        var copied = Result<Void, Error>.failure(CocoaError(.fileReadUnknown))
        NSFileCoordinator().coordinate(readingItemAt: source, options: [], error: &refused) { file in
            copied = Result { try FileManager.default.copyItem(at: file, to: copy) }
        }
        if let refused { throw refused }
        try copied.get()
    }

    /// The SHA-256 of the file's bytes as 64 lowercase hex digits, the tail of `lectern_pages_<sha256>`: the same file
    /// is the same PDF on any phone, whatever its place.
    static func sha256(of file: URL) -> String? {
        guard let handle = try? FileHandle(forReadingFrom: file) else { return nil }
        defer { try? handle.close() }
        var hash = SHA256()
        do {
            while try autoreleasepool(invoking: {
                guard let data = try handle.read(upToCount: 1 << 20), !data.isEmpty else { return false }
                hash.update(data: data)
                return true
            }) {}
        } catch {
            return nil
        }
        return hash.finalize().map { String(format: "%02x", $0) }.joined()
    }
}
