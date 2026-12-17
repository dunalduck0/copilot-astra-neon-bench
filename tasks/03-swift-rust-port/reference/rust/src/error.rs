use std::fmt;

/// Every fallible operation in the crate returns this error type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReleaseKitError {
    InvalidVersion(String),
    InvalidLicenseKey(String),
    InvalidDate(String),
    InvalidUrl(String),
    InvalidManifest { line: usize, reason: String },
    DuplicateVersion(String),
}

impl fmt::Display for ReleaseKitError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::InvalidVersion(why) => write!(f, "invalid version: {why}"),
            Self::InvalidLicenseKey(why) => write!(f, "invalid license key: {why}"),
            Self::InvalidDate(why) => write!(f, "invalid date: {why}"),
            Self::InvalidUrl(why) => write!(f, "invalid download URL: {why}"),
            Self::InvalidManifest { line, reason } => write!(f, "manifest line {line}: {reason}"),
            Self::DuplicateVersion(v) => write!(f, "duplicate version {v}"),
        }
    }
}

impl std::error::Error for ReleaseKitError {}

/// Trims the ASCII whitespace bytes (space, tab, LF, CR, form feed) from both ends.
pub(crate) fn trim_ascii_ws(s: &str) -> &str {
    s.trim_matches(|c| matches!(c, ' ' | '\t' | '\n' | '\r' | '\x0C'))
}
