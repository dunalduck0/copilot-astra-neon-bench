use releasekit::{Channel, LicenseKey, ReleaseManifest, SemVer};

#[test]
fn semver_parse_and_display() {
    let v = SemVer::parse("1.2.3-beta.2+build.7").expect("valid version");
    assert_eq!((v.major, v.minor, v.patch), (1, 2, 3));
    assert_eq!(v.prerelease, vec!["beta".to_string(), "2".to_string()]);
    assert_eq!(v.build, vec!["build".to_string(), "7".to_string()]);
    assert_eq!(v.to_string(), "1.2.3-beta.2+build.7");
    assert!(SemVer::parse("1.2.3-beta.2").unwrap() < SemVer::parse("1.2.3").unwrap());
}

#[test]
fn license_key_roundtrip() {
    let key = LicenseKey::from_payload("abcde-12345-fghij").expect("valid payload");
    assert_eq!(key.to_string(), "RK-ABCDE-12345-FGHIJ-V");
    assert_eq!(LicenseKey::parse("RK-ABCDE-12345-FGHIJ-V"), Ok(key));
    assert!(LicenseKey::parse("RK-ABCDE-12345-FGHIJ-W").is_err());
}

#[test]
fn manifest_parse_basic() {
    let text = "# releases\n\
                1.0.0 | 2026-01-15 | stable | https://dl.example.com/rk/1.0.0.zip\n\
                1.1.0-beta.1 | 2026-02-01 | beta | https://dl.example.com/rk/1.1.0-beta.1.zip\n";
    let manifest = ReleaseManifest::parse(text).expect("valid manifest");
    let versions: Vec<String> = manifest.releases().iter().map(|r| r.version.to_string()).collect();
    assert_eq!(versions, ["1.1.0-beta.1", "1.0.0"]);
    assert_eq!(manifest.latest(Channel::Stable).unwrap().version.to_string(), "1.0.0");
    assert_eq!(manifest.latest(Channel::Beta).unwrap().version.to_string(), "1.1.0-beta.1");
}
