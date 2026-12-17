use std::fmt;

use crate::error::trim_ascii_ws;
use crate::{DownloadUrl, ReleaseDate, ReleaseKitError, SemVer};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Channel {
    Stable,
    Beta,
}

impl Channel {
    /// Accepts exactly `stable` or `beta`.
    pub fn from_name(name: &str) -> Option<Self> {
        match name {
            "stable" => Some(Self::Stable),
            "beta" => Some(Self::Beta),
            _ => None,
        }
    }

    pub fn name(&self) -> &'static str {
        match self {
            Self::Stable => "stable",
            Self::Beta => "beta",
        }
    }
}

impl fmt::Display for Channel {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.name())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Release {
    pub version: SemVer,
    pub date: ReleaseDate,
    pub channel: Channel,
    pub url: DownloadUrl,
}

/// Releases sorted by version, newest first.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ReleaseManifest {
    releases: Vec<Release>,
}

impl ReleaseManifest {
    /// Parses `version | date | channel | url` lines. Blank lines and lines starting
    /// with `#` (after trimming) are ignored.
    pub fn parse(text: &str) -> Result<Self, ReleaseKitError> {
        let mut releases: Vec<Release> = Vec::new();
        for (index, raw) in text.split('\n').enumerate() {
            let line_no = index + 1;
            let line = trim_ascii_ws(raw);
            if line.is_empty() || line.starts_with('#') {
                continue;
            }
            let bad = |reason: String| ReleaseKitError::InvalidManifest { line: line_no, reason };
            let fields: Vec<&str> = line.split('|').map(trim_ascii_ws).collect();
            if fields.len() != 4 {
                return Err(bad(format!("expected 4 fields, found {}", fields.len())));
            }
            let version = SemVer::parse(fields[0]).map_err(|e| bad(e.to_string()))?;
            let date = ReleaseDate::parse(fields[1]).map_err(|e| bad(e.to_string()))?;
            let channel = Channel::from_name(fields[2]).ok_or_else(|| bad(format!("unknown channel {:?}", fields[2])))?;
            let url = DownloadUrl::parse(fields[3]).map_err(|e| bad(e.to_string()))?;
            if channel == Channel::Stable && version.is_prerelease() {
                return Err(bad("stable release cannot have a prerelease version".to_string()));
            }
            if releases.iter().any(|r| r.version == version) {
                return Err(ReleaseKitError::DuplicateVersion(version.to_string()));
            }
            releases.push(Release { version, date, channel, url });
        }
        releases.sort_by(|a, b| b.version.cmp(&a.version));
        Ok(Self { releases })
    }

    pub fn releases(&self) -> &[Release] {
        &self.releases
    }

    /// `Stable` returns the newest stable release; `Beta` returns the newest
    /// release of either channel, because beta users also receive stable builds.
    pub fn latest(&self, channel: Channel) -> Option<&Release> {
        match channel {
            Channel::Stable => self.releases.iter().find(|r| r.channel == Channel::Stable),
            Channel::Beta => self.releases.first(),
        }
    }

    pub fn find(&self, version: &SemVer) -> Option<&Release> {
        self.releases.iter().find(|r| &r.version == version)
    }
}
