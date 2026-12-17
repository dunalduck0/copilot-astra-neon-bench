import XCTest
import ReleaseKit

private func publicErrorKind<T>(_ body: () throws -> T) -> String {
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

final class PublicTests: XCTestCase {
    func testParseAndFormatSemVer() throws {
        let version = try SemVer.parse("1.2.3-beta.2+build.7")
        XCTAssertEqual(version.major, 1)
        XCTAssertEqual(version.minor, 2)
        XCTAssertEqual(version.patch, 3)
        XCTAssertEqual(version.prerelease, ["beta", "2"])
        XCTAssertEqual(version.build, ["build", "7"])
        XCTAssertEqual(version.description, "1.2.3-beta.2+build.7")
        XCTAssertLessThan(try SemVer.parse("1.2.3-beta.2"), try SemVer.parse("1.2.3"))
        XCTAssertEqual(publicErrorKind { try SemVer.parse("1.2") }, "version")
    }

    func testLicenseKeyRoundTrip() throws {
        let key = try LicenseKey(payload: "abcde-12345-fghij")
        XCTAssertEqual(key.description, "RK-ABCDE-12345-FGHIJ-V")
        XCTAssertEqual(try LicenseKey.parse("RK-ABCDE-12345-FGHIJ-V"), key)
        XCTAssertEqual(publicErrorKind { try LicenseKey.parse("RK-ABCDE-12345-FGHIJ-W") }, "license")
    }

    func testDownloadURLBasics() throws {
        let url = try DownloadURL.parse("https://dl.example.com/rk/1.0.0.zip")
        XCTAssertEqual(url.host, "dl.example.com")
        XCTAssertNil(url.port)
        XCTAssertEqual(url.path, "/rk/1.0.0.zip")
        XCTAssertEqual(publicErrorKind { try DownloadURL.parse("http://dl.example.com/rk/1.0.0.zip") }, "url")
    }

    func testManifestParseAndLatest() throws {
        let text = """
        # releases
        1.0.0 | 2026-01-15 | stable | https://dl.example.com/rk/1.0.0.zip
        1.1.0-beta.1 | 2026-02-01 | beta | https://dl.example.com/rk/1.1.0-beta.1.zip
        """
        let manifest = try ReleaseManifest.parse(text)
        XCTAssertEqual(manifest.releases.map(\.version.description), ["1.1.0-beta.1", "1.0.0"])
        XCTAssertEqual(manifest.latest(for: .stable)?.version.description, "1.0.0")
        XCTAssertEqual(manifest.latest(for: .beta)?.version.description, "1.1.0-beta.1")
        XCTAssertEqual(manifest.latest(for: .stable)?.date.description, "2026-01-15")
    }
}
