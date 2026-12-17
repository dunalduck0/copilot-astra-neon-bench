public enum Channel: String, Sendable, Hashable, CaseIterable, CustomStringConvertible {
    case stable
    case beta

    public var description: String { rawValue }
}

public struct Release: Sendable, Hashable {
    public let version: SemVer
    public let date: ReleaseDate
    public let channel: Channel
    public let url: DownloadURL

    public init(version: SemVer, date: ReleaseDate, channel: Channel, url: DownloadURL) {
        self.version = version
        self.date = date
        self.channel = channel
        self.url = url
    }
}

/// A list of releases parsed from a line-based text format:
///
///     # comment
///     1.2.0 | 2026-03-14 | stable | https://downloads.example.com/1.2.0.zip
///
/// Each line is trimmed of ASCII whitespace (so CRLF files work). Blank lines and
/// lines starting with `#` are ignored. Every other line must have exactly four
/// `|`-separated fields (each trimmed): version, date, channel (`stable` or
/// `beta`, lowercase) and download URL. A stable release must not have a
/// prerelease version. Any problem on a line throws
/// `ReleaseKitError.invalidManifest(line:reason:)` with the 1-based line number,
/// except a version that has the same precedence as an earlier line (build
/// metadata is ignored, so `1.0.0` and `1.0.0+rebuild` clash), which throws
/// `ReleaseKitError.duplicateVersion`.
public struct ReleaseManifest: Sendable, Hashable {
    /// Sorted by version, newest first.
    public let releases: [Release]

    public static func parse(_ text: String) throws -> ReleaseManifest {
        var releases: [Release] = []
        let lines = Array(text.utf8).split(separator: UInt8(ascii: "\n"), omittingEmptySubsequences: false)
        for (index, raw) in lines.enumerated() {
            let lineNumber = index + 1
            let line = ASCII.trim(raw)
            if line.isEmpty || line.first == UInt8(ascii: "#") { continue }

            func bad(_ reason: String) -> ReleaseKitError { .invalidManifest(line: lineNumber, reason: reason) }
            func field<T>(_ body: () throws -> T) throws -> T {
                do { return try body() } catch { throw bad(String(describing: error)) }
            }

            let fields = line.split(separator: UInt8(ascii: "|"), omittingEmptySubsequences: false)
                .map { ASCII.string(ASCII.trim($0)) }
            guard fields.count == 4 else { throw bad("expected 4 fields, found \(fields.count)") }
            let version = try field { try SemVer.parse(fields[0]) }
            let date = try field { try ReleaseDate.parse(fields[1]) }
            guard let channel = Channel(rawValue: fields[2]) else { throw bad("unknown channel \(fields[2])") }
            let url = try field { try DownloadURL.parse(fields[3]) }
            if channel == .stable && version.isPrerelease {
                throw bad("stable release cannot have a prerelease version")
            }
            if releases.contains(where: { $0.version == version }) {
                throw ReleaseKitError.duplicateVersion(version.description)
            }
            releases.append(Release(version: version, date: date, channel: channel, url: url))
        }
        releases.sort { $0.version > $1.version }
        return ReleaseManifest(releases: releases)
    }

    /// `.stable` returns the newest stable release. `.beta` returns the newest
    /// release of either channel, because beta users also receive stable builds.
    public func latest(for channel: Channel) -> Release? {
        switch channel {
        case .stable: return releases.first { $0.channel == .stable }
        case .beta: return releases.first
        }
    }

    public func release(for version: SemVer) -> Release? {
        releases.first { $0.version == version }
    }
}
