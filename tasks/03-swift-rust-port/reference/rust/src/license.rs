use std::fmt;
use std::str::FromStr;

use crate::error::trim_ascii_ws;
use crate::ReleaseKitError;

const ALPHABET: &[u8; 36] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const PREFIX: &str = "RK";
const PAYLOAD_LEN: usize = 15;

/// A license key of the form `RK-XXXXX-XXXXX-XXXXX-C`.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct LicenseKey {
    payload: String,
    check: char,
}

impl LicenseKey {
    /// Parses a key after trimming ASCII whitespace, upper-casing ASCII letters
    /// and dropping every `-`.
    pub fn parse(input: &str) -> Result<Self, ReleaseKitError> {
        let compact = normalize(input)?;
        if compact.len() != PREFIX.len() + PAYLOAD_LEN + 1 {
            return Err(invalid("wrong length"));
        }
        if !compact.starts_with(PREFIX) {
            return Err(invalid("missing RK prefix"));
        }
        let payload = &compact[PREFIX.len()..PREFIX.len() + PAYLOAD_LEN];
        let check = char::from(compact.as_bytes()[compact.len() - 1]);
        if checksum(payload) != check {
            return Err(invalid("checksum mismatch"));
        }
        Ok(Self { payload: payload.to_string(), check })
    }

    /// Builds a key from its 15 payload characters, computing the check character.
    pub fn from_payload(payload: &str) -> Result<Self, ReleaseKitError> {
        let payload = normalize(payload)?;
        if payload.len() != PAYLOAD_LEN {
            return Err(invalid("payload must have 15 characters"));
        }
        let check = checksum(&payload);
        Ok(Self { payload, check })
    }

    pub fn payload(&self) -> &str {
        &self.payload
    }

    pub fn check_char(&self) -> char {
        self.check
    }
}

fn invalid(why: &str) -> ReleaseKitError {
    ReleaseKitError::InvalidLicenseKey(why.to_string())
}

fn normalize(input: &str) -> Result<String, ReleaseKitError> {
    let mut out = String::new();
    for c in trim_ascii_ws(input).chars() {
        if c == '-' {
            continue;
        }
        if !c.is_ascii_alphanumeric() {
            return Err(invalid("only ASCII letters and digits are allowed"));
        }
        out.push(c.to_ascii_uppercase());
    }
    Ok(out)
}

fn value(b: u8) -> usize {
    if b.is_ascii_digit() {
        usize::from(b - b'0')
    } else {
        usize::from(b - b'A') + 10
    }
}

/// Weighted sum of the payload values (weights 1..=15) modulo 36.
fn checksum(payload: &str) -> char {
    let sum: usize = payload.bytes().enumerate().map(|(i, b)| value(b) * (i + 1)).sum();
    char::from(ALPHABET[sum % 36])
}

impl fmt::Display for LicenseKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let p = &self.payload;
        write!(f, "{PREFIX}-{}-{}-{}-{}", &p[0..5], &p[5..10], &p[10..15], self.check)
    }
}

impl FromStr for LicenseKey {
    type Err = ReleaseKitError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s)
    }
}
