use std::cmp::Ordering;
use std::collections::HashSet;

use releasekit::{Channel, DownloadUrl, LicenseKey, ReleaseDate, ReleaseKitError, ReleaseManifest, SemVer};

fn v(s: &str) -> SemVer {
    SemVer::parse(s).unwrap_or_else(|e| panic!("{s} should parse: {e}"))
}

fn is_invalid_version(r: Result<SemVer, ReleaseKitError>) -> bool {
    matches!(r, Err(ReleaseKitError::InvalidVersion(_)))
}

#[test]
fn hidden_semver_rejects_component_overflow() {
    for s in ["18446744073709551616.0.0", "0.18446744073709551616.0", "0.0.99999999999999999999999"] {
        assert!(is_invalid_version(SemVer::parse(s)), "{s} must be rejected");
    }
    let max = v("18446744073709551615.18446744073709551615.18446744073709551615");
    assert_eq!(max.major, u64::MAX);
    assert!(is_invalid_version(max.bump_major()));
    assert!(is_invalid_version(max.bump_minor()));
    assert!(is_invalid_version(max.bump_patch()));
}

#[test]
fn hidden_semver_rejects_leading_zeros() {
    for s in ["01.0.0", "1.02.0", "1.0.00", "1.0.0-01", "1.0.0-rc.007"] {
        assert!(is_invalid_version(SemVer::parse(s)), "{s} must be rejected");
    }
    for s in ["0.0.0", "1.0.0-0", "1.0.0-0a", "1.0.0-rc.0", "1.0.0+001", "1.0.0-x-01"] {
        assert!(SemVer::parse(s).is_ok(), "{s} must be accepted");
    }
}

#[test]
fn hidden_semver_rejects_malformed() {
    let bad = [
        "", "1", "1.0", "1.0.0.0", "v1.0.0", " 1.0.0", "1.0.0 ", "1.0.0-", "1.0.0+", "1.0.0-a..b",
        "1.0.0+a..b", "1.0.0-a_b", "+1.0.0", "1.-1.0", "1.0.0-\u{3b2}", "\u{ff11}.0.0", "1..0", "1.0.0+a+b",
    ];
    for s in bad {
        assert!(is_invalid_version(SemVer::parse(s)), "{s:?} must be rejected");
    }
    assert_eq!("1.0.0-x.7.z.92".parse::<SemVer>().map(|x| x.to_string()), Ok("1.0.0-x.7.z.92".to_string()));
}

#[test]
fn hidden_semver_prerelease_precedence() {
    let chain = [
        "2.0.0-dev", "2.0.0-dev.3", "2.0.0-dev.10", "2.0.0-dev.preview", "2.0.0-rc", "2.0.0-rc.1", "2.0.0",
        "2.0.1-0", "2.0.1", "2.1.0", "10.0.0",
    ];
    for pair in chain.windows(2) {
        assert!(v(pair[0]) < v(pair[1]), "{} < {}", pair[0], pair[1]);
        assert!(v(pair[1]) > v(pair[0]), "{} > {}", pair[1], pair[0]);
    }
    assert!(v("1.0.0-9") < v("1.0.0-a"), "numeric identifiers sort before alphanumeric");
    assert!(v("1.0.0-99999999999999999999999") > v("1.0.0-100"), "large numeric identifiers compare numerically");
    assert!(v("1.0.0-B") < v("1.0.0-a"), "alphanumeric identifiers compare in ASCII order");
    let mut shuffled: Vec<SemVer> = chain.iter().rev().map(|s| v(s)).collect();
    shuffled.sort();
    let sorted: Vec<String> = shuffled.iter().map(|x| x.to_string()).collect();
    assert_eq!(sorted, chain);
}

#[test]
fn hidden_semver_build_metadata_ignored() {
    let a = v("3.1.4-rc.1+linux.x64");
    let b = v("3.1.4-rc.1+20261201");
    assert_eq!(a, b);
    assert_eq!(a.cmp(&b), Ordering::Equal);
    let set: HashSet<SemVer> = [a.clone(), b, v("3.1.4-rc.1")].into_iter().collect();
    assert_eq!(set.len(), 1);
    assert_eq!(a.to_string(), "3.1.4-rc.1+linux.x64");
    assert_ne!(v("3.1.4-rc.1"), v("3.1.4"));
}

#[test]
fn hidden_semver_bumps() {
    let base = v("1.4.9-rc.1+b.5");
    assert!(base.is_prerelease());
    assert_eq!(base.bump_patch().unwrap().to_string(), "1.4.10");
    assert_eq!(base.bump_minor().unwrap().to_string(), "1.5.0");
    assert_eq!(base.bump_major().unwrap().to_string(), "2.0.0");
    assert!(!base.bump_patch().unwrap().is_prerelease());
    assert_eq!(SemVer::new(0, 9, 3).to_string(), "0.9.3");
}

#[test]
fn hidden_license_rejects_non_ascii_letters() {
    let good = "RK-ZZZZZ-00000-QWERT-U";
    assert!(LicenseKey::parse(good).is_ok());
    for bad in [
        "RK-ZZZZZ-00000-QW\u{c9}RT-U",
        "RK-ZZZZZ-00000-QW\u{e9}RT-U",
        "RK-ZZZZZ-0000\u{ff10}-QWERT-U",
        "RK-ZZZZZ-00000-QWERT-\u{df}",
        "RK-\u{3a9}ZZZZ-00000-QWERT-U",
    ] {
        assert!(
            matches!(LicenseKey::parse(bad), Err(ReleaseKitError::InvalidLicenseKey(_))),
            "{bad} must be rejected"
        );
    }
    assert!(matches!(LicenseKey::from_payload("\u{c9}BCDE12345FGHIJ"), Err(ReleaseKitError::InvalidLicenseKey(_))));
}

#[test]
fn hidden_license_normalization_and_checksum() {
    let canonical = LicenseKey::parse("RK-ZZZZZ-00000-QWERT-U").unwrap();
    assert_eq!(canonical.payload(), "ZZZZZ00000QWERT");
    assert_eq!(canonical.check_char(), 'U');
    for variant in ["  rk-zzzzz-00000-qwert-u\n", "RKZZZZZ00000QWERTU", "\trkZZZZZ-00000qwert-U  "] {
        assert_eq!(LicenseKey::parse(variant).as_ref(), Ok(&canonical), "{variant:?}");
    }
    assert_eq!(LicenseKey::from_payload("ZZZZZ00000QWERT").unwrap(), canonical);
    assert_eq!(LicenseKey::from_payload("00000-00000-00000").unwrap().to_string(), "RK-00000-00000-00000-0");
    assert_eq!(LicenseKey::from_payload("10000-00000-00001").unwrap().check_char(), 'G');
    for bad in [
        "RK-ZZZZZ-00000-QWERT-V",
        "RX-ZZZZZ-00000-QWERT-U",
        "RK-ZZZZZ-00000-QWER-U",
        "RK-ZZZZZ-00000-QWERTY-U",
        "RK_ZZZZZ_00000_QWERT_U",
        "RK ZZZZZ 00000 QWERT U",
        "",
    ] {
        assert!(matches!(LicenseKey::parse(bad), Err(ReleaseKitError::InvalidLicenseKey(_))), "{bad:?}");
    }
    assert!(LicenseKey::from_payload("ABCDE").is_err());
}

#[test]
fn hidden_url_validation_edge_cases() {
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
        "https://b\u{fc}cher.example/a.zip",
        "https://-dl.example.com/a.zip",
        "https://dl-.example.com/a.zip",
        "https://dl..example.com/a.zip",
        "https://dl.example.com./a.zip",
        "https://dl_files.example.com/a.zip",
        "https://[::1]/a.zip",
    ];
    for s in bad {
        assert!(matches!(DownloadUrl::parse(s), Err(ReleaseKitError::InvalidUrl(_))), "{s:?} must be rejected");
    }
    assert_eq!(DownloadUrl::parse("https://dl.example.com:65535/a.zip").unwrap().port(), Some(65535));
    assert_eq!(DownloadUrl::parse("https://dl.example.com:1/a.zip").unwrap().port(), Some(1));
    assert_eq!(DownloadUrl::parse("https://xn--bcher-kva.example/a.zip").unwrap().host(), "xn--bcher-kva.example");
    assert_eq!(DownloadUrl::parse("https://localhost/a").unwrap().port(), None);
}

#[test]
fn hidden_url_normalization() {
    let u = DownloadUrl::parse("HTTPS://Downloads.Example.COM:8443/Path/File.ZIP?arch=arm64#top").unwrap();
    assert_eq!(u.host(), "downloads.example.com");
    assert_eq!(u.port(), Some(8443));
    assert_eq!(u.path(), "/Path/File.ZIP?arch=arm64#top");
    assert_eq!(u.to_string(), "https://downloads.example.com:8443/Path/File.ZIP?arch=arm64#top");
    assert_eq!(DownloadUrl::parse("https://Example.com").unwrap().to_string(), "https://example.com/");
    assert_eq!(DownloadUrl::parse("https://example.com?x=1").unwrap().path(), "/?x=1");
    assert_eq!(
        DownloadUrl::parse("https://EXAMPLE.com/a").unwrap(),
        DownloadUrl::parse("https://example.COM/a").unwrap()
    );
}

#[test]
fn hidden_date_leap_years() {
    for ok in ["2024-02-29", "2000-02-29", "1600-02-29", "2026-12-31", "2026-04-30", "0001-01-01", "9999-12-31"] {
        assert_eq!(ReleaseDate::parse(ok).map(|d| d.to_string()), Ok(ok.to_string()));
    }
    for bad in [
        "2023-02-29", "1900-02-29", "2100-02-29", "2026-04-31", "2026-13-01", "2026-00-10", "2026-01-00",
        "0000-01-01", "2026-1-01", "2026/01/01", "26-01-01", "2026-01-01 ", "2026-0a-01", "+026-01-01",
    ] {
        assert!(matches!(ReleaseDate::parse(bad), Err(ReleaseKitError::InvalidDate(_))), "{bad:?}");
    }
    assert!(ReleaseDate::is_leap_year(2024) && ReleaseDate::is_leap_year(2000));
    assert!(!ReleaseDate::is_leap_year(2100) && !ReleaseDate::is_leap_year(2026));
    let d = ReleaseDate::new(99, 1, 5).unwrap();
    assert_eq!((d.year(), d.month(), d.day()), (99, 1, 5));
    assert_eq!(d.to_string(), "0099-01-05");
    assert!(ReleaseDate::new(2026, 2, 29).is_err());
    assert!(ReleaseDate::parse("2026-01-31").unwrap() < ReleaseDate::parse("2026-02-01").unwrap());
}

#[test]
fn hidden_manifest_duplicates_and_latest() {
    let text = "# ReleaseKit downloads\r\n\
                \r\n\
                1.9.0 | 2026-03-01 | stable | https://dl.example.com/1.9.0.zip\r\n\
                2.0.0-rc.2 | 2026-05-02 | beta | https://dl.example.com/2.0.0-rc.2.zip\r\n\
                \t1.10.0|2026-04-01|stable|HTTPS://DL.Example.com/1.10.0.zip  \r\n\
                2.0.0-rc.10 | 2026-05-20 | beta | https://dl.example.com/2.0.0-rc.10.zip\r\n";
    let m = ReleaseManifest::parse(text).expect("valid manifest");
    let order: Vec<String> = m.releases().iter().map(|r| r.version.to_string()).collect();
    assert_eq!(order, ["2.0.0-rc.10", "2.0.0-rc.2", "1.10.0", "1.9.0"]);
    let stable = m.latest(Channel::Stable).unwrap();
    assert_eq!(stable.version.to_string(), "1.10.0");
    assert_eq!(stable.url.to_string(), "https://dl.example.com/1.10.0.zip");
    assert_eq!(stable.date.to_string(), "2026-04-01");
    assert_eq!(m.latest(Channel::Beta).unwrap().version.to_string(), "2.0.0-rc.10");
    assert_eq!(m.find(&v("1.9.0")).map(|r| r.channel), Some(Channel::Stable));
    assert!(m.find(&v("1.9.1")).is_none());

    let only_stable = ReleaseManifest::parse("1.0.0 | 2026-01-01 | stable | https://a.example/1\n").unwrap();
    assert_eq!(only_stable.latest(Channel::Beta).unwrap().version.to_string(), "1.0.0");
    let only_beta = ReleaseManifest::parse("1.0.0-beta | 2026-01-01 | beta | https://a.example/1\n").unwrap();
    assert!(only_beta.latest(Channel::Stable).is_none());
    let empty = ReleaseManifest::parse("# nothing yet\n\n").unwrap();
    assert!(empty.releases().is_empty() && empty.latest(Channel::Beta).is_none());

    let dup = "1.0.0 | 2026-01-01 | stable | https://a.example/1\n\
               1.0.0+rebuild | 2026-01-02 | beta | https://a.example/2\n";
    assert!(matches!(ReleaseManifest::parse(dup), Err(ReleaseKitError::DuplicateVersion(_))));

    let cases = [
        ("1.0.0 | 2026-01-01 | stable\n", 1),
        ("# c\n1.0.0 | 2026-01-01 | stable | https://a.example/1\n1.1.0-rc.1 | 2026-01-05 | stable | https://a.example/2\n", 3),
        ("\n\n1.0.0 | 2026-02-30 | stable | https://a.example/1\n", 3),
        ("1.0.0 | 2026-01-01 | Stable | https://a.example/1\n", 1),
        ("1.0.0 | 2026-01-01 | stable | https://a.example/1\n1.0.1 | 2026-01-02 | beta | http://a.example/2\n", 2),
        ("01.0.0 | 2026-01-01 | stable | https://a.example/1\n", 1),
    ];
    for (text, line) in cases {
        match ReleaseManifest::parse(text) {
            Err(ReleaseKitError::InvalidManifest { line: got, .. }) => assert_eq!(got, line, "{text:?}"),
            other => panic!("expected InvalidManifest at line {line} for {text:?}, got {other:?}"),
        }
    }
}
