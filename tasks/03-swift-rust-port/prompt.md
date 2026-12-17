This workspace contains a small Swift 6 library, `ReleaseKit`, in `swift/` (sources in `swift/Sources/ReleaseKit/`, tests in `swift/Tests/ReleaseKitTests/`). Port it to idiomatic Rust in the Cargo crate in `rust/` (crate name `releasekit`).

Requirements:

- Same observable behaviour as the Swift code: every rule it enforces (parsing, validation, normalization, ordering, error cases) must hold in Rust too. Treat the Swift sources and tests as the specification. A Swift toolchain may not be installed on this machine, so do not rely on running them.
- Zero external crates: `rust/Cargo.toml` must not gain any `[dependencies]`, `[dev-dependencies]` or `[build-dependencies]` entries. Standard library only.
- `cargo test` must pass and `cargo clippy --all-targets -- -D warnings` must report nothing (run both from `rust/`).
- Port the Swift tests to Rust tests as well (you can add them under `rust/tests/` or as unit tests). Keep the existing `rust/tests/public.rs` passing; do not delete it.
- Leave `swift/` unchanged.

The crate will also be checked by tests you cannot see, so implement exactly this public API (everything re-exported at the crate root; how you organise modules internally is up to you):

```rust
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReleaseKitError {
    InvalidVersion(String),
    InvalidLicenseKey(String),
    InvalidDate(String),
    InvalidUrl(String),
    InvalidManifest { line: usize, reason: String }, // line is 1-based
    DuplicateVersion(String),
}
// + impl Display, impl std::error::Error

#[derive(Debug, Clone)]
pub struct SemVer { pub major: u64, pub minor: u64, pub patch: u64, pub prerelease: Vec<String>, pub build: Vec<String> }
impl SemVer {
    pub fn new(major: u64, minor: u64, patch: u64) -> SemVer;
    pub fn parse(s: &str) -> Result<SemVer, ReleaseKitError>;
    pub fn is_prerelease(&self) -> bool;
    pub fn bump_major(&self) -> Result<SemVer, ReleaseKitError>;
    pub fn bump_minor(&self) -> Result<SemVer, ReleaseKitError>;
    pub fn bump_patch(&self) -> Result<SemVer, ReleaseKitError>;
}
// + PartialEq, Eq, Hash, PartialOrd, Ord (same semantics as the Swift Equatable/Hashable/Comparable), Display, FromStr

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct LicenseKey { /* private */ }
impl LicenseKey {
    pub fn parse(s: &str) -> Result<LicenseKey, ReleaseKitError>;
    pub fn from_payload(payload: &str) -> Result<LicenseKey, ReleaseKitError>;
    pub fn payload(&self) -> &str;     // the 15 payload characters, no prefix or dashes
    pub fn check_char(&self) -> char;
}
// + Display (canonical form), FromStr

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct ReleaseDate { /* private */ }
impl ReleaseDate {
    pub fn new(year: u32, month: u32, day: u32) -> Result<ReleaseDate, ReleaseKitError>;
    pub fn parse(s: &str) -> Result<ReleaseDate, ReleaseKitError>;
    pub fn year(&self) -> u32;
    pub fn month(&self) -> u32;
    pub fn day(&self) -> u32;
    pub fn is_leap_year(year: u32) -> bool;
}
// + Display ("YYYY-MM-DD")

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct DownloadUrl { /* private */ }
impl DownloadUrl {
    pub fn parse(s: &str) -> Result<DownloadUrl, ReleaseKitError>;
    pub fn host(&self) -> &str;
    pub fn port(&self) -> Option<u16>;
    pub fn path(&self) -> &str;
}
// + Display (normalized URL)

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Channel { Stable, Beta }
impl Channel {
    pub fn from_name(name: &str) -> Option<Channel>;
    pub fn name(&self) -> &'static str;
}
// + Display

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Release { pub version: SemVer, pub date: ReleaseDate, pub channel: Channel, pub url: DownloadUrl }

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ReleaseManifest { /* private */ }
impl ReleaseManifest {
    pub fn parse(text: &str) -> Result<ReleaseManifest, ReleaseKitError>;
    pub fn releases(&self) -> &[Release];
    pub fn latest(&self, channel: Channel) -> Option<&Release>;
    pub fn find(&self, version: &SemVer) -> Option<&Release>;
}
```

Each error variant corresponds to the Swift `ReleaseKitError` case of the same name; the `String` payloads are free-form messages, except that `DuplicateVersion` carries the duplicated version. When you are done, briefly summarise anything in the Swift code that needed special care in Rust.
