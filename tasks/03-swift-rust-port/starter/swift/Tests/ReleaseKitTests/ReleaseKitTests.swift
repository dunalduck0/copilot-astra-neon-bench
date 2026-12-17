import XCTest
import ReleaseKit

private func errorKind<T>(_ body: () throws -> T) -> String {
    do {
        _ = try body()
        return "no error"
    } catch let error as ReleaseKitError {
        switch error {
        case .invalidVersion: return "version"
        case .invalidLicenseKey: return "license"
        case .invalidDate: return "date"
        case .invalidURL: return "url"
        case .invalidManifest(let line, _): return "manifest:\(line)"
        case .duplicateVersion: return "duplicate"
        }
    } catch {
        return "foreign error"
    }
}

private func ver(_ text: String) throws -> SemVer {
    try SemVer.parse(text)
}

final class SemVerTests: XCTestCase {
    func testParsesAllParts() throws {
        let v = try ver("4.5.6-alpha.3+exp.sha.5114f85")
        XCTAssertEqual([v.major, v.minor, v.patch], [4, 5, 6])
        XCTAssertEqual(v.prerelease, ["alpha", "3"])
        XCTAssertEqual(v.build, ["exp", "sha", "5114f85"])
        XCTAssertEqual(v.description, "4.5.6-alpha.3+exp.sha.5114f85")
        XCTAssertTrue(v.isPrerelease)
    }

    func testRejectsMalformedVersions() {
        for text in ["", "1.2", "1.2.3.4", "v1.2.3", "1.2.3-", "1.2.3-a..b", "1.2.3+", " 1.2.3", "1.2.x"] {
            XCTAssertEqual(errorKind { try SemVer.parse(text) }, "version", "\"\(text)\"")
        }
    }

    func testRejectsLeadingZeros() {
        XCTAssertEqual(errorKind { try SemVer.parse("1.05.0") }, "version")
        XCTAssertEqual(errorKind { try SemVer.parse("1.0.0-alpha.02") }, "version")
        XCTAssertEqual(errorKind { try SemVer.parse("1.0.0+02") }, "no error")
    }

    func testCoreOrdering() throws {
        XCTAssertLessThan(try ver("1.9.0"), try ver("1.10.0"))
        XCTAssertLessThan(try ver("0.9.99"), try ver("1.0.0"))
        XCTAssertGreaterThan(try ver("2.0.0"), try ver("1.99.99"))
    }

    func testPrereleaseOrdering() throws {
        XCTAssertLessThan(try ver("1.0.0-alpha"), try ver("1.0.0"))
        XCTAssertLessThan(try ver("1.0.0-alpha"), try ver("1.0.0-alpha.1"))
        XCTAssertLessThan(try ver("1.0.0-beta.2"), try ver("1.0.0-beta.11"))
        XCTAssertLessThan(try ver("1.0.0-1"), try ver("1.0.0-beta"))
    }

    func testBuildMetadataDoesNotAffectEquality() throws {
        XCTAssertEqual(try ver("1.0.0+a"), try ver("1.0.0+b"))
        XCTAssertEqual(try ver("1.0.0+a").hashValue, try ver("1.0.0").hashValue)
    }

    func testBumping() throws {
        let v = try ver("2.3.4-beta.1")
        XCTAssertEqual(try v.bumpingPatch().description, "2.3.5")
        XCTAssertEqual(try v.bumpingMinor().description, "2.4.0")
        XCTAssertEqual(try v.bumpingMajor().description, "3.0.0")
    }
}

final class LicenseKeyTests: XCTestCase {
    func testCreatesCanonicalKey() throws {
        let key = try LicenseKey(payload: "ABCDE12345FGHIJ")
        XCTAssertEqual(key.description, "RK-ABCDE-12345-FGHIJ-V")
        XCTAssertEqual(key.checkCharacter, "V")
        XCTAssertEqual(key.payload, "ABCDE12345FGHIJ")
    }

    func testNormalizesInput() throws {
        let key = try LicenseKey.parse(" rk-abcde-12345-fghij-v ")
        XCTAssertEqual(key, try LicenseKey.parse("RKABCDE12345FGHIJV"))
        XCTAssertEqual(key.description, "RK-ABCDE-12345-FGHIJ-V")
    }

    func testRejectsBadKeys() {
        for text in ["RK-ABCDE-12345-FGHIJ-X", "XX-ABCDE-12345-FGHIJ-V", "RK-ABCDE-12345-FGHI-V", "RK-ABCDE-12345-FGHIJ-V!"] {
            XCTAssertEqual(errorKind { try LicenseKey.parse(text) }, "license", text)
        }
    }
}

final class ReleaseDateTests: XCTestCase {
    func testParsesAndFormats() throws {
        let date = try ReleaseDate.parse("2026-07-04")
        XCTAssertEqual([date.year, date.month, date.day], [2026, 7, 4])
        XCTAssertEqual(date.description, "2026-07-04")
        XCTAssertLessThan(try ReleaseDate.parse("2025-12-31"), date)
    }

    func testValidatesCalendar() {
        XCTAssertEqual(errorKind { try ReleaseDate.parse("2024-02-29") }, "no error")
        XCTAssertEqual(errorKind { try ReleaseDate.parse("2025-02-29") }, "date")
        XCTAssertEqual(errorKind { try ReleaseDate.parse("2026-06-31") }, "date")
        XCTAssertEqual(errorKind { try ReleaseDate.parse("2026-6-30") }, "date")
    }
}

final class DownloadURLTests: XCTestCase {
    func testParsesAndNormalizes() throws {
        let url = try DownloadURL.parse("https://CDN.Example.org:9443/files/rk.tar.gz")
        XCTAssertEqual(url.host, "cdn.example.org")
        XCTAssertEqual(url.port, 9443)
        XCTAssertEqual(url.path, "/files/rk.tar.gz")
        XCTAssertEqual(url.description, "https://cdn.example.org:9443/files/rk.tar.gz")
        XCTAssertEqual(try DownloadURL.parse("https://cdn.example.org").path, "/")
    }

    func testRejectsUnsafeURLs() {
        for text in ["http://cdn.example.org/a", "https://bob@cdn.example.org/a", "https://cdn.example.org:99999/a", "https://cdn example.org/a", "https:///a"] {
            XCTAssertEqual(errorKind { try DownloadURL.parse(text) }, "url", text)
        }
    }
}

final class ReleaseManifestTests: XCTestCase {
    private let sample = """
    # ReleaseKit
    1.0.0 | 2026-01-10 | stable | https://dl.example.com/1.0.0.zip

    1.2.0-beta.1 | 2026-03-01 | beta | https://dl.example.com/1.2.0-beta.1.zip
    1.1.0 | 2026-02-01 | stable | https://dl.example.com/1.1.0.zip
    """

    func testParsesAndSortsNewestFirst() throws {
        let manifest = try ReleaseManifest.parse(sample)
        XCTAssertEqual(manifest.releases.map(\.version.description), ["1.2.0-beta.1", "1.1.0", "1.0.0"])
        XCTAssertEqual(manifest.releases.last?.date.description, "2026-01-10")
        XCTAssertEqual(manifest.release(for: try ver("1.1.0"))?.url.host, "dl.example.com")
    }

    func testLatestPerChannel() throws {
        let manifest = try ReleaseManifest.parse(sample)
        XCTAssertEqual(manifest.latest(for: .stable)?.version.description, "1.1.0")
        XCTAssertEqual(manifest.latest(for: .beta)?.version.description, "1.2.0-beta.1")
    }

    func testChannelNames() {
        XCTAssertEqual(Channel(rawValue: "stable"), .stable)
        XCTAssertEqual(Channel(rawValue: "beta"), .beta)
        XCTAssertNil(Channel(rawValue: "Beta"))
        XCTAssertEqual(Channel.beta.description, "beta")
    }

    func testReportsErrorsWithLineNumbers() {
        XCTAssertEqual(errorKind { try ReleaseManifest.parse("# x\n1.0.0 | 2026-01-10 | stable\n") }, "manifest:2")
        XCTAssertEqual(errorKind { try ReleaseManifest.parse("1.0.0 | 2026-01-10 | nightly | https://a.example/1\n") }, "manifest:1")
        let dup = "1.0.0 | 2026-01-10 | stable | https://a.example/1\n1.0.0 | 2026-01-11 | stable | https://a.example/2\n"
        XCTAssertEqual(errorKind { try ReleaseManifest.parse(dup) }, "duplicate")
    }
}
