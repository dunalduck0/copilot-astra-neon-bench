/// A validated, normalized `https` download URL.
///
/// Rules (no URL library is used):
/// - the whole string must be printable ASCII: spaces, control characters and
///   any non-ASCII byte are rejected. Internationalized hosts must therefore be
///   given in punycode (`xn--...`); a raw `bücher.example` is rejected;
/// - the scheme must be `https` (case-insensitive) followed by `://`;
/// - userinfo (`user@` / `user:pass@`) is rejected;
/// - an optional port must be 1...5 ASCII digits with a value in 1...65535;
/// - the host is lower-cased, then must be non-empty, at most 253 bytes, and made
///   of dot-separated labels of 1...63 `[a-z0-9-]` bytes that do not start or end
///   with `-` (so no empty labels, no trailing dot, no IP-literal brackets);
/// - everything from the first `/`, `?` or `#` after the host is kept verbatim as
///   `path`; a `/` is prepended when it does not start with one, and an empty
///   path becomes `/`.
public struct DownloadURL: Sendable, Hashable, CustomStringConvertible {
    public let host: String
    public let port: UInt16?
    /// Path plus any query and fragment, always starting with `/`.
    public let path: String

    public static func parse(_ input: String) throws -> DownloadURL {
        let bytes = Array(input.utf8)
        if bytes.isEmpty { throw invalid("empty URL") }
        if bytes.contains(where: { $0 <= 0x20 || $0 >= 0x7F }) {
            throw invalid("URL must be printable ASCII without spaces")
        }
        guard let separator = firstIndex(of: Array("://".utf8), in: bytes) else { throw invalid("missing scheme") }
        let scheme = bytes[..<separator].map(ASCII.lowercased)
        guard scheme == Array("https".utf8) else { throw invalid("only https URLs are allowed") }

        let rest = bytes[(separator + 3)...]
        let authorityEnd = rest.firstIndex(where: { $0 == UInt8(ascii: "/") || $0 == UInt8(ascii: "?") || $0 == UInt8(ascii: "#") }) ?? rest.endIndex
        let authority = rest[..<authorityEnd]
        let tail = rest[authorityEnd...]
        if authority.contains(UInt8(ascii: "@")) { throw invalid("userinfo is not allowed") }

        var hostBytes = authority
        var port: UInt16?
        if let colon = authority.firstIndex(of: UInt8(ascii: ":")) {
            hostBytes = authority[..<colon]
            port = try parsePort(authority[(colon + 1)...])
        }
        let host = hostBytes.map(ASCII.lowercased)
        try validateHost(host)

        let path: String
        if tail.isEmpty {
            path = "/"
        } else if tail.first == UInt8(ascii: "/") {
            path = ASCII.string(tail)
        } else {
            path = "/" + ASCII.string(tail)
        }
        return DownloadURL(host: ASCII.string(host), port: port, path: path)
    }

    public var description: String {
        var text = "https://" + host
        if let port { text += ":\(port)" }
        return text + path
    }

    private static func invalid(_ why: String) -> ReleaseKitError { .invalidURL(why) }

    private static func firstIndex(of needle: [UInt8], in haystack: [UInt8]) -> Int? {
        guard haystack.count >= needle.count else { return nil }
        for start in 0...(haystack.count - needle.count) where Array(haystack[start..<(start + needle.count)]) == needle {
            return start
        }
        return nil
    }

    private static func parsePort(_ bytes: ArraySlice<UInt8>) throws -> UInt16 {
        guard (1...5).contains(bytes.count), bytes.allSatisfy(ASCII.isDigit) else { throw invalid("invalid port") }
        let value = bytes.reduce(0) { $0 * 10 + Int($1 - UInt8(ascii: "0")) }
        guard (1...65535).contains(value) else { throw invalid("port out of range") }
        return UInt16(value)
    }

    private static func validateHost(_ host: [UInt8]) throws {
        guard !host.isEmpty && host.count <= 253 else { throw invalid("invalid host length") }
        for label in host.split(separator: UInt8(ascii: "."), omittingEmptySubsequences: false) {
            let ok = !label.isEmpty
                && label.count <= 63
                && label.first != UInt8(ascii: "-")
                && label.last != UInt8(ascii: "-")
                && label.allSatisfy { ASCII.isLower($0) || ASCII.isDigit($0) || $0 == UInt8(ascii: "-") }
            guard ok else { throw invalid("invalid host") }
        }
    }
}
