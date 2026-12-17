//! ReleaseKit: semantic versions, license keys and release manifests.
//!
//! A dependency-free Rust port of the Swift `ReleaseKit` package.

mod date;
mod error;
mod license;
mod manifest;
mod semver;
mod url;

pub use date::ReleaseDate;
pub use error::ReleaseKitError;
pub use license::LicenseKey;
pub use manifest::{Channel, Release, ReleaseManifest};
pub use semver::SemVer;
pub use url::DownloadUrl;
