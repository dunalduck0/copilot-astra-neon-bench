import XCTest
import ReleaseKit

private func hiddenErrorKind<T>(_ body: () throws -> T) -> String {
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

private func hv(_ text: String) throws -> SemVer {
    try SemVer.parse(text)
}

final class HiddenTests: XCTestCase {
    func testSemVerRejectsComponentOverflow() throws {
        for text in ["18446744073709551616.0.0", "0.18446744073709551616.0", "0.0.99999999999999999999999"] {
            XCTAssertEqual(hiddenErrorKind { try SemVer.parse(text) }, "version", text)
        }
        let max = try hv("18446744073709551615.18446744073709551615.18446744073709551615")
        XCTAssertEqual(max.major, UInt64.max)
        XCTAssertEqual(hiddenErrorKind { try max.bumpingMajor() }, "version")
        XCTAssertEqual(hiddenErrorKind { try max.bumpingMinor() }, "version")
        XCTAssertEqual(hiddenErrorKind { try max.bumpingPatch() }, "version")
    }

    func testSemVerRejectsLeadingZeros() throws {
        for text in ["01.0.0", "1.02.0", "1.0.00", "1.0.0-01", "1.0.0-rc.007"] {
            XCTAssertEqual(hiddenErrorKind { try SemVer.parse(text) }, "version", text)
        }
        for text in ["0.0.0", "1.0.0-0", "1.0.0-0a", "1.0.0-rc.0", "1.0.0+001", "1.0.0-x-01"] {
            XCTAssertEqual(hiddenErrorKind { try SemVer.parse(text) }, "no error", text)
        }
    }

    func testSemVerRejectsMalformed() throws {
        let bad = [
            "", "1", "1.0", "1.0.0.0", "v1.0.0", " 1.0.0", "1.0.0 ", "1.0.0-", "1.0.0+", "1.0.0-a..b",
            "1.0.0+a..b", "1.0.0-a_b", "+1.0.0", "1.-1.0", "1.0.0-\u{3B2}", "\u{FF11}.0.0", "1..0", "1.0.0+a+b",
        ]
        for text in bad {
            XCTAssertEqual(hiddenErrorKind { try SemVer.parse(text) }, "version", "\"\(text)\"")
        }
        XCTAssertEqual(try hv("1.0.0-x.7.z.92").description, "1.0.0-x.7.z.92")
    }

    func testSemVerPrereleasePrecedence() throws {
        let chain = [
            "2.0.0-dev", "2.0.0-dev.3", "2.0.0-dev.10", "2.0.0-dev.preview", "2.0.0-rc", "2.0.0-rc.1", "2.0.0",
            "2.0.1-0", "2.0.1", "2.1.0", "10.0.0",
        ]
        for i in 0..<(chain.count - 1) {
            XCTAssertLessThan(try hv(chain[i]), try hv(chain[i + 1]), "\(chain[i]) < \(chain[i + 1])")
            XCTAssertGreaterThan(try hv(chain[i + 1]), try hv(chain[i]), "\(chain[i + 1]) > \(chain[i])")
        }
        XCTAssertLessThan(try hv("1.0.0-9"), try hv("1.0.0-a"))
        XCTAssertGreaterThan(try hv("1.0.0-99999999999999999999999"), try hv("1.0.0-100"))
        XCTAssertLessThan(try hv("1.0.0-B"), try hv("1.0.0-a"))
        let sorted = try chain.reversed().map(hv).sorted().map(\.description)
        XCTAssertEqual(sorted, chain)
    }

    func testSemVerBuildMetadataIgnored() throws {
        let a = try hv("3.1.4-rc.1+linux.x64")
        let b = try hv("3.1.4-rc.1+20261201")
        XCTAssertEqual(a, b)
        XCTAssertFalse(a < b)
        XCTAssertFalse(b < a)
        let plain = try hv("3.1.4-rc.1")
        XCTAssertEqual(Set([a, b, plain]).count, 1)
        XCTAssertEqual(a.description, "3.1.4-rc.1+linux.x64")
        XCTAssertNotEqual(try hv("3.1.4-rc.1"), try hv("3.1.4"))
    }

    func testSemVerBumps() throws {
        let base = try hv("1.4.9-rc.1+b.5")
        XCTAssertTrue(base.isPrerelease)
        XCTAssertEqual(try base.bumpingPatch().description, "1.4.10")
        XCTAssertEqual(try base.bumpingMinor().description, "1.5.0")
        XCTAssertEqual(try base.bumpingMajor().description, "2.0.0")
        XCTAssertFalse(try base.bumpingPatch().isPrerelease)
        XCTAssertEqual(SemVer(major: 0, minor: 9, patch: 3).description, "0.9.3")
    }

    func testLicenseRejectsNonASCIILetters() throws {
        XCTAssertEqual(hiddenErrorKind { try LicenseKey.parse("RK-ZZZZZ-00000-QWERT-U") }, "no error")
        let bad = [
            "RK-ZZZZZ-00000-QW\u{C9}RT-U",
            "RK-ZZZZZ-00000-QW\u{E9}RT-U",
            "RK-ZZZZZ-0000\u{FF10}-QWERT-U",
            "RK-ZZZZZ-00000-QWERT-\u{DF}",
            "RK-\u{3A9}ZZZZ-00000-QWERT-U",
        ]
        for text in bad {
            XCTAssertEqual(hiddenErrorKind { try LicenseKey.parse(text) }, "license", text)
        }
        XCTAssertEqual(hiddenErrorKind { try LicenseKey(payload: "\u{C9}BCDE12345FGHIJ") }, "license")
    }

    func testLicenseNormalizationAndChecksum() throws {
        let canonical = try LicenseKey.parse("RK-ZZZZZ-00000-QWERT-U")
        XCTAssertEqual(canonical.payload, "ZZZZZ00000QWERT")
        XCTAssertEqual(canonical.checkCharacter, "U")
        for variant in ["  rk-zzzzz-00000-qwert-u\n", "RKZZZZZ00000QWERTU", "\trkZZZZZ-00000qwert-U  "] {
            XCTAssertEqual(try LicenseKey.parse(variant), canonical, variant)
        }
        XCTAssertEqual(try LicenseKey(payload: "ZZZZZ00000QWERT"), canonical)
        XCTAssertEqual(try LicenseKey(payload: "00000-00000-00000").description, "RK-00000-00000-00000-0")
        XCTAssertEqual(try LicenseKey(payload: "10000-00000-00001").checkCharacter, "G")
        let bad = [
            "RK-ZZZZZ-00000-QWERT-V",
            "RX-ZZZZZ-00000-QWERT-U",
            "RK-ZZZZZ-00000-QWER-U",
            "RK-ZZZZZ-00000-QWERTY-U",
            "RK_ZZZZZ_00000_QWERT_U",
            "RK ZZZZZ 00000 QWERT U",
            "",
        ]
        for text in bad {
            XCTAssertEqual(hiddenErrorKind { try LicenseKey.parse(text) }, "license", "\"\(text)\"")
        }
        XCTAssertEqual(hiddenErrorKind { try LicenseKey(payload: "ABCDE") }, "license")
    }

    func testURLValidationEdgeCases() throws {
        let bad = [
            "https://user@dl.example.com/a.zip",
            "https://user:pw@dl.example.com/a.zip",
            "https://dl.example.com:0/a.zip",
            "https://dl.example.com:65536/a.zip",
            "https://dl.example.com:/a.zip",
            "https://dl.example.com:8x/a.zip",
            "http://dl.example.com/a.zip",
            "ftp://dl.example.com/a.zip",
            "dl.example.com/a.zip",
            "https://",
            "https:///a.zip",
            "https://dl.example.com/my file.zip",
            "https://dl example.com/a.zip",
            "https://b\u{FC}cher.example/a.zip",
            "https://-dl.example.com/a.zip",
            "https://dl-.example.com/a.zip",
            "https://dl..example.com/a.zip",
            "https://dl.example.com./a.zip",
            "https://dl_files.example.com/a.zip",
            "https://[::1]/a.zip",
        ]
        for text in bad {
            XCTAssertEqual(hiddenErrorKind { try DownloadURL.parse(text) }, "url", text)
        }
        XCTAssertEqual(try DownloadURL.parse("https://dl.example.com:65535/a.zip").port, 65535)
        XCTAssertEqual(try DownloadURL.parse("https://dl.example.com:1/a.zip").port, 1)
        XCTAssertEqual(try DownloadURL.parse("https://xn--bcher-kva.example/a.zip").host, "xn--bcher-kva.example")
        XCTAssertNil(try DownloadURL.parse("https://localhost/a").port)
    }

    func testURLNormalization() throws {
        let url = try DownloadURL.parse("HTTPS://Downloads.Example.COM:8443/Path/File.ZIP?arch=arm64#top")
        XCTAssertEqual(url.host, "downloads.example.com")
        XCTAssertEqual(url.port, 8443)
        XCTAssertEqual(url.path, "/Path/File.ZIP?arch=arm64#top")
        XCTAssertEqual(url.description, "https://downloads.example.com:8443/Path/File.ZIP?arch=arm64#top")
        XCTAssertEqual(try DownloadURL.parse("https://Example.com").description, "https://example.com/")
        XCTAssertEqual(try DownloadURL.parse("https://example.com?x=1").path, "/?x=1")
        XCTAssertEqual(try DownloadURL.parse("https://EXAMPLE.com/a"), try DownloadURL.parse("https://example.COM/a"))
    }

    func testDateLeapYears() throws {
        for text in ["2024-02-29", "2000-02-29", "1600-02-29", "2026-12-31", "2026-04-30", "0001-01-01", "9999-12-31"] {
            XCTAssertEqual(try ReleaseDate.parse(text).description, text)
        }
        let bad = [
            "2023-02-29", "1900-02-29", "2100-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-01-00",
            "0000-01-01", "2026-1-01", "2026/01/01", "26-01-01", "2026-01-01 ", "2026-0a-01", "+026-01-01",
        ]
        for text in bad {
            XCTAssertEqual(hiddenErrorKind { try ReleaseDate.parse(text) }, "date", "\"\(text)\"")
        }
        XCTAssertTrue(ReleaseDate.isLeapYear(2024))
        XCTAssertTrue(ReleaseDate.isLeapYear(2000))
        XCTAssertFalse(ReleaseDate.isLeapYear(2100))
        XCTAssertFalse(ReleaseDate.isLeapYear(2026))
        let date = try ReleaseDate(year: 99, month: 1, day: 5)
        XCTAssertEqual(date.description, "0099-01-05")
        XCTAssertEqual(hiddenErrorKind { try ReleaseDate(year: 2026, month: 2, day: 29) }, "date")
        XCTAssertLessThan(try ReleaseDate.parse("2026-01-31"), try ReleaseDate.parse("2026-02-01"))
    }

    func testManifestSortingAndLatest() throws {
        let text = "# ReleaseKit downloads\r\n"
            + "\r\n"
            + "1.9.0 | 2026-03-01 | stable | https://dl.example.com/1.9.0.zip\r\n"
            + "2.0.0-rc.2 | 2026-05-02 | beta | https://dl.example.com/2.0.0-rc.2.zip\r\n"
            + "\t1.10.0|2026-04-01|stable|HTTPS://DL.Example.com/1.10.0.zip  \r\n"
            + "2.0.0-rc.10 | 2026-05-20 | beta | https://dl.example.com/2.0.0-rc.10.zip\r\n"
        let manifest = try ReleaseManifest.parse(text)
        XCTAssertEqual(manifest.releases.map(\.version.description), ["2.0.0-rc.10", "2.0.0-rc.2", "1.10.0", "1.9.0"])
        let stable = try XCTUnwrap(manifest.latest(for: .stable))
        XCTAssertEqual(stable.version.description, "1.10.0")
        XCTAssertEqual(stable.url.description, "https://dl.example.com/1.10.0.zip")
        XCTAssertEqual(stable.date.description, "2026-04-01")
        XCTAssertEqual(manifest.latest(for: .beta)?.version.description, "2.0.0-rc.10")
        XCTAssertEqual(manifest.release(for: try hv("1.9.0"))?.channel, .stable)
        XCTAssertNil(manifest.release(for: try hv("1.9.1")))

        let onlyStable = try ReleaseManifest.parse("1.0.0 | 2026-01-01 | stable | https://a.example/1\n")
        XCTAssertEqual(onlyStable.latest(for: .beta)?.version.description, "1.0.0")
        let onlyBeta = try ReleaseManifest.parse("1.0.0-beta | 2026-01-01 | beta | https://a.example/1\n")
        XCTAssertNil(onlyBeta.latest(for: .stable))
        let empty = try ReleaseManifest.parse("# nothing yet\n\n")
        XCTAssertTrue(empty.releases.isEmpty)
        XCTAssertNil(empty.latest(for: .beta))
    }

    func testManifestRejectsDuplicatesAndBadLines() throws {
        let dup = "1.0.0 | 2026-01-01 | stable | https://a.example/1\n"
            + "1.0.0+rebuild | 2026-01-02 | beta | https://a.example/2\n"
        XCTAssertEqual(hiddenErrorKind { try ReleaseManifest.parse(dup) }, "duplicate")

        let cases: [(String, Int)] = [
            ("1.0.0 | 2026-01-01 | stable\n", 1),
            ("# c\n1.0.0 | 2026-01-01 | stable | https://a.example/1\n1.1.0-rc.1 | 2026-01-05 | stable | https://a.example/2\n", 3),
            ("\n\n1.0.0 | 2026-02-30 | stable | https://a.example/1\n", 3),
            ("1.0.0 | 2026-01-01 | Stable | https://a.example/1\n", 1),
            ("1.0.0 | 2026-01-01 | stable | https://a.example/1\n1.0.1 | 2026-01-02 | beta | http://a.example/2\n", 2),
            ("01.0.0 | 2026-01-01 | stable | https://a.example/1\n", 1),
        ]
        for (text, line) in cases {
            XCTAssertEqual(hiddenErrorKind { try ReleaseManifest.parse(text) }, "manifest:\(line)", text)
        }
    }

    func testValuesCrossConcurrencyDomains() async throws {
        let manifest = try ReleaseManifest.parse("""
        1.2.0 | 2026-06-01 | stable | https://dl.example.com/1.2.0.zip
        1.3.0-beta.1 | 2026-06-10 | beta | https://dl.example.com/1.3.0-beta.1.zip
        """)
        let key = try LicenseKey(payload: "ZZZZZ00000QWERT")
        let summary = await Task.detached {
            let stable = manifest.latest(for: .stable)?.version.description ?? "none"
            let beta = manifest.latest(for: .beta)?.url.description ?? "none"
            return "\(stable) \(beta) \(key)"
        }.value
        XCTAssertEqual(summary, "1.2.0 https://dl.example.com/1.3.0-beta.1.zip RK-ZZZZZ-00000-QWERT-U")
        let versions = try await withThrowingTaskGroup(of: String.self) { group in
            for text in ["1.0.0", "1.0.0-rc.1", "0.9.9"] {
                group.addTask { try SemVer.parse(text).bumpingMinor().description }
            }
            var out: [String] = []
            for try await value in group { out.append(value) }
            return out.sorted()
        }
        XCTAssertEqual(versions, ["0.10.0", "1.1.0", "1.1.0"])
    }
}
