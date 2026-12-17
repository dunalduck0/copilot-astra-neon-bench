use std::cmp::Ordering;
use std::fmt;
use std::hash::{Hash, Hasher};
use std::str::FromStr;

use crate::ReleaseKitError;

/// A semantic version `MAJOR.MINOR.PATCH[-prerelease][+build]`.
///
/// Equality, hashing and ordering follow SemVer 2.0 precedence, so build
/// metadata is ignored by all three.
#[derive(Debug, Clone)]
pub struct SemVer {
    pub major: u64,
    pub minor: u64,
    pub patch: u64,
    pub prerelease: Vec<String>,
    pub build: Vec<String>,
}

impl SemVer {
    pub fn new(major: u64, minor: u64, patch: u64) -> Self {
        Self { major, minor, patch, prerelease: Vec::new(), build: Vec::new() }
    }

    pub fn parse(input: &str) -> Result<Self, ReleaseKitError> {
        let err = |why: &str| ReleaseKitError::InvalidVersion(format!("{why}: {input:?}"));
        if input.is_empty() {
            return Err(err("empty version"));
        }
        if !input.is_ascii() {
            return Err(err("non-ASCII character"));
        }
        let (rest, build) = match input.split_once('+') {
            Some((r, b)) => (r, Some(b)),
            None => (input, None),
        };
        let (core, pre) = match rest.split_once('-') {
            Some((c, p)) => (c, Some(p)),
            None => (rest, None),
        };
        let parts: Vec<&str> = core.split('.').collect();
        if parts.len() != 3 {
            return Err(err("expected MAJOR.MINOR.PATCH"));
        }
        let major = parse_numeric(parts[0]).ok_or_else(|| err("invalid major component"))?;
        let minor = parse_numeric(parts[1]).ok_or_else(|| err("invalid minor component"))?;
        let patch = parse_numeric(parts[2]).ok_or_else(|| err("invalid patch component"))?;
        let prerelease = match pre {
            Some(p) => parse_identifiers(p, true).ok_or_else(|| err("invalid prerelease"))?,
            None => Vec::new(),
        };
        let build = match build {
            Some(b) => parse_identifiers(b, false).ok_or_else(|| err("invalid build metadata"))?,
            None => Vec::new(),
        };
        Ok(Self { major, minor, patch, prerelease, build })
    }

    pub fn is_prerelease(&self) -> bool {
        !self.prerelease.is_empty()
    }

    pub fn bump_major(&self) -> Result<Self, ReleaseKitError> {
        let major = self.major.checked_add(1).ok_or_else(overflow)?;
        Ok(Self::new(major, 0, 0))
    }

    pub fn bump_minor(&self) -> Result<Self, ReleaseKitError> {
        let minor = self.minor.checked_add(1).ok_or_else(overflow)?;
        Ok(Self::new(self.major, minor, 0))
    }

    pub fn bump_patch(&self) -> Result<Self, ReleaseKitError> {
        let patch = self.patch.checked_add(1).ok_or_else(overflow)?;
        Ok(Self::new(self.major, self.minor, patch))
    }
}

fn overflow() -> ReleaseKitError {
    ReleaseKitError::InvalidVersion("component overflow".to_string())
}

fn is_digits(s: &str) -> bool {
    !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit())
}

fn parse_numeric(s: &str) -> Option<u64> {
    if !is_digits(s) || (s.len() > 1 && s.starts_with('0')) {
        return None;
    }
    s.parse::<u64>().ok()
}

fn parse_identifiers(s: &str, numeric_no_leading_zero: bool) -> Option<Vec<String>> {
    let mut out = Vec::new();
    for ident in s.split('.') {
        if ident.is_empty() || !ident.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
            return None;
        }
        if numeric_no_leading_zero && is_digits(ident) && ident.len() > 1 && ident.starts_with('0') {
            return None;
        }
        out.push(ident.to_string());
    }
    Some(out)
}

fn cmp_identifier(a: &str, b: &str) -> Ordering {
    match (is_digits(a), is_digits(b)) {
        // No leading zeros, so a longer numeric identifier is always larger.
        (true, true) => a.len().cmp(&b.len()).then_with(|| a.cmp(b)),
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        (false, false) => a.cmp(b),
    }
}

fn cmp_prerelease(a: &[String], b: &[String]) -> Ordering {
    match (a.is_empty(), b.is_empty()) {
        (true, true) => Ordering::Equal,
        (true, false) => Ordering::Greater,
        (false, true) => Ordering::Less,
        (false, false) => {
            for (x, y) in a.iter().zip(b) {
                let o = cmp_identifier(x, y);
                if o != Ordering::Equal {
                    return o;
                }
            }
            a.len().cmp(&b.len())
        }
    }
}

impl Ord for SemVer {
    fn cmp(&self, other: &Self) -> Ordering {
        (self.major, self.minor, self.patch)
            .cmp(&(other.major, other.minor, other.patch))
            .then_with(|| cmp_prerelease(&self.prerelease, &other.prerelease))
    }
}

impl PartialOrd for SemVer {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl PartialEq for SemVer {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == Ordering::Equal
    }
}

impl Eq for SemVer {}

impl Hash for SemVer {
    fn hash<H: Hasher>(&self, state: &mut H) {
        self.major.hash(state);
        self.minor.hash(state);
        self.patch.hash(state);
        self.prerelease.hash(state);
    }
}

impl fmt::Display for SemVer {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}.{}.{}", self.major, self.minor, self.patch)?;
        if !self.prerelease.is_empty() {
            write!(f, "-{}", self.prerelease.join("."))?;
        }
        if !self.build.is_empty() {
            write!(f, "+{}", self.build.join("."))?;
        }
        Ok(())
    }
}

impl FromStr for SemVer {
    type Err = ReleaseKitError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s)
    }
}
