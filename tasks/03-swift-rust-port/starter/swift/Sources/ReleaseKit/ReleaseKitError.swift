/// Every throwing API in ReleaseKit throws this error type.
public enum ReleaseKitError: Error, Equatable, Sendable, CustomStringConvertible {
    case invalidVersion(String)
    case invalidLicenseKey(String)
    case invalidDate(String)
    case invalidURL(String)
    /// `line` is 1-based.
    case invalidManifest(line: Int, reason: String)
    /// Carries the duplicated version as written in the manifest.
    case duplicateVersion(String)

    public var description: String {
        switch self {
        case .invalidVersion(let why): return "invalid version: \(why)"
        case .invalidLicenseKey(let why): return "invalid license key: \(why)"
        case .invalidDate(let why): return "invalid date: \(why)"
        case .invalidURL(let why): return "invalid download URL: \(why)"
        case .invalidManifest(let line, let reason): return "manifest line \(line): \(reason)"
        case .duplicateVersion(let version): return "duplicate version \(version)"
        }
    }
}

/// Byte-level ASCII helpers. ReleaseKit deliberately works on UTF-8 bytes so that
/// non-ASCII letters and digits (for example "É" or a full-width "１") are never
/// mistaken for valid characters.
enum ASCII {
    static func isDigit(_ b: UInt8) -> Bool { b >= 0x30 && b <= 0x39 }
    static func isUpper(_ b: UInt8) -> Bool { b >= 0x41 && b <= 0x5A }
    static func isLower(_ b: UInt8) -> Bool { b >= 0x61 && b <= 0x7A }
    static func isAlphanumeric(_ b: UInt8) -> Bool { isDigit(b) || isUpper(b) || isLower(b) }
    /// Space, tab, LF, CR and form feed.
    static func isWhitespace(_ b: UInt8) -> Bool {
        b == 0x20 || b == 0x09 || b == 0x0A || b == 0x0D || b == 0x0C
    }
    static func uppercased(_ b: UInt8) -> UInt8 { isLower(b) ? b - 0x20 : b }
    static func lowercased(_ b: UInt8) -> UInt8 { isUpper(b) ? b + 0x20 : b }

    static func trim(_ bytes: ArraySlice<UInt8>) -> ArraySlice<UInt8> {
        var slice = bytes
        while let first = slice.first, isWhitespace(first) { slice = slice.dropFirst() }
        while let last = slice.last, isWhitespace(last) { slice = slice.dropLast() }
        return slice
    }

    static func string<C: Collection>(_ bytes: C) -> String where C.Element == UInt8 {
        String(decoding: bytes, as: UTF8.self)
    }

    /// Lexicographic comparison of byte sequences: -1, 0 or 1.
    static func compare(_ a: [UInt8], _ b: [UInt8]) -> Int {
        for (x, y) in zip(a, b) where x != y {
            return x < y ? -1 : 1
        }
        return a.count == b.count ? 0 : (a.count < b.count ? -1 : 1)
    }

    static func padded(_ value: Int, width: Int) -> String {
        let digits = String(value)
        return String(repeating: "0", count: max(0, width - digits.count)) + digits
    }
}
