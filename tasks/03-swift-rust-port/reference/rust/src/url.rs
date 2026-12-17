use std::fmt;

use crate::ReleaseKitError;

/// A validated `https` download URL.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct DownloadUrl {
    host: String,
    port: Option<u16>,
    path: String,
}

fn invalid(why: &str) -> ReleaseKitError {
    ReleaseKitError::InvalidUrl(why.to_string())
}

impl DownloadUrl {
    pub fn parse(input: &str) -> Result<Self, ReleaseKitError> {
        if input.is_empty() {
            return Err(invalid("empty URL"));
        }
        // Rejects whitespace, control characters and any non-ASCII byte (IDN hosts must be punycode).
        if input.bytes().any(|b| b <= 0x20 || b >= 0x7F) {
            return Err(invalid("URL must be printable ASCII without spaces"));
        }
        let (scheme, rest) = input.split_once("://").ok_or_else(|| invalid("missing scheme"))?;
        if !scheme.eq_ignore_ascii_case("https") {
            return Err(invalid("only https URLs are allowed"));
        }
        let auth_end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
        let (authority, tail) = rest.split_at(auth_end);
        if authority.contains('@') {
            return Err(invalid("userinfo is not allowed"));
        }
        let (host, port) = match authority.split_once(':') {
            Some((h, p)) => (h, Some(parse_port(p)?)),
            None => (authority, None),
        };
        let host = host.to_ascii_lowercase();
        validate_host(&host)?;
        let path = if tail.is_empty() {
            "/".to_string()
        } else if tail.starts_with('/') {
            tail.to_string()
        } else {
            format!("/{tail}")
        };
        Ok(Self { host, port, path })
    }

    pub fn host(&self) -> &str {
        &self.host
    }

    pub fn port(&self) -> Option<u16> {
        self.port
    }

    pub fn path(&self) -> &str {
        &self.path
    }
}

fn parse_port(p: &str) -> Result<u16, ReleaseKitError> {
    if p.is_empty() || p.len() > 5 || !p.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid("invalid port"));
    }
    match p.parse::<u32>() {
        Ok(n) if (1..=65535).contains(&n) => Ok(n as u16),
        _ => Err(invalid("port out of range")),
    }
}

fn validate_host(host: &str) -> Result<(), ReleaseKitError> {
    if host.is_empty() || host.len() > 253 {
        return Err(invalid("invalid host length"));
    }
    for label in host.split('.') {
        let ok = !label.is_empty()
            && label.len() <= 63
            && !label.starts_with('-')
            && !label.ends_with('-')
            && label.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
        if !ok {
            return Err(invalid("invalid host"));
        }
    }
    Ok(())
}

impl fmt::Display for DownloadUrl {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "https://{}", self.host)?;
        if let Some(port) = self.port {
            write!(f, ":{port}")?;
        }
        write!(f, "{}", self.path)
    }
}
