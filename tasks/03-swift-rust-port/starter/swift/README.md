# ReleaseKit

A small, dependency-free Swift 6 package (no Foundation) for release tooling:
semantic versions, license keys and release manifests. Requires Swift 6
language mode (`swift-tools-version:6.0`) and builds with strict concurrency
checking: every public type is `Sendable`, without `@unchecked Sendable` or
`nonisolated(unsafe)`.

All throwing APIs throw `ReleaseKitError`:

| case | thrown by |
| --- | --- |
| `.invalidVersion(String)` | `SemVer.parse`, `bumping*()` on overflow |
| `.invalidLicenseKey(String)` | `LicenseKey.parse`, `LicenseKey(payload:)` |
| `.invalidDate(String)` | `ReleaseDate.parse`, `ReleaseDate(year:month:day:)` |
| `.invalidURL(String)` | `DownloadURL.parse` |
| `.invalidManifest(line: Int, reason: String)` | `ReleaseManifest.parse` (1-based line) |
| `.duplicateVersion(String)` | `ReleaseManifest.parse` |

String payloads are human-readable messages.

All text handling is byte-level ASCII: non-ASCII letters or digits (`É`, `ß`,
full-width `１`) are never accepted where an ASCII letter or digit is expected.
"ASCII whitespace" means space, tab, LF, CR and form feed.

## SemVer

`MAJOR.MINOR.PATCH[-prerelease][+build]`, following SemVer 2.0.

- `SemVer.parse(_:)` is strict: no surrounding whitespace, no `v` prefix,
  ASCII only, exactly three numeric core components.
- Numeric components are ASCII digits without leading zeros (`0` is fine,
  `01` is not) and must fit in `UInt64`; larger values are rejected, never
  wrapped or trapped.
- Prerelease and build identifiers are dot-separated, non-empty and made of
  `[0-9A-Za-z-]`. Numeric prerelease identifiers must not have leading zeros;
  build identifiers may (`+001` is valid).
- Precedence: compare major, minor, patch numerically; a version with a
  prerelease is lower than the same version without one; prerelease identifiers
  are compared left to right — numeric ones numerically (any size), alphanumeric
  ones in ASCII order, numeric < alphanumeric — and a shorter list is lower when
  all shared identifiers are equal.
- Build metadata is ignored by `==`, `hash(into:)` and `<`, but kept by
  `description` (`"1.0.0+a" == "1.0.0+b"`).
- `bumpingMajor()`, `bumpingMinor()`, `bumpingPatch()` increment one component,
  reset the lower ones to 0, drop prerelease and build, and throw
  `.invalidVersion` if the component would overflow.
- `isPrerelease`, `description` (canonical string).

## LicenseKey

Canonical form `RK-XXXXX-XXXXX-XXXXX-C`: the prefix `RK`, a 15-character
payload in three groups of five, and one check character. All characters are
ASCII uppercase letters or digits.

- Check character: map `0`–`9` to 0–9 and `A`–`Z` to 10–35, multiply the
  payload values by weights 1, 2, …, 15 (left to right), sum, take the sum modulo
  36 and map it back through the same alphabet. Example:
  `RK-ABCDE-12345-FGHIJ-V`.
- `LicenseKey.parse(_:)` normalizes first: trim ASCII whitespace, upper-case
  ASCII letters and ignore every `-`. The result must be exactly `RK` + 15
  payload characters + the correct check character; any other character
  (including non-ASCII letters) is rejected.
- `LicenseKey(payload:)` normalizes 15 payload characters the same way and
  computes the check character.
- `payload` (15 characters, no prefix or dashes), `checkCharacter`,
  `description` (canonical form). Keys are `Hashable`.

## ReleaseDate

- `ReleaseDate.parse(_:)` accepts exactly `YYYY-MM-DD` (10 ASCII characters,
  zero-padded). `ReleaseDate(year:month:day:)` validates the same rules.
- Year 1…9999, month 1…12, day valid for the month. Leap years follow the
  Gregorian rule: divisible by 4, except centuries, except centuries divisible
  by 400 (2000 and 2024 are leap years, 1900 and 2100 are not).
- `ReleaseDate.isLeapYear(_:)`, `Comparable` chronologically, `description`
  zero-padded (`0099-01-05`).

## DownloadURL

`DownloadURL.parse(_:)` validates download links without any URL library:

- The whole string must be printable ASCII: spaces, control characters and
  non-ASCII bytes are rejected. Internationalized hosts are therefore only
  accepted in punycode form (`xn--bcher-kva.example`), never raw (`bücher.example`).
- Scheme must be `https` (case-insensitive) followed by `://`.
- Userinfo (`user@host`, `user:pass@host`) is rejected.
- Optional port: 1–5 ASCII digits with a value in 1…65535 (`:0`, `:65536` and
  an empty `:` are rejected).
- The host is lower-cased, must be non-empty and at most 253 bytes, and
  consists of dot-separated labels of 1–63 characters from `[a-z0-9-]` that do
  not start or end with `-` (no empty labels, no trailing dot, no `[...]` IP
  literals, no `_`).
- Everything from the first `/`, `?` or `#` after the host is kept verbatim as
  `path`; a `/` is prepended if missing, and an empty path becomes `/`.
- `host`, `port` (`UInt16?`), `path`, and `description`, the normalized URL
  (`HTTPS://Example.COM:8443/A?b` → `https://example.com:8443/A?b`).

## ReleaseManifest

A text format with one release per line:

```
# ReleaseKit downloads
1.2.0       | 2026-03-14 | stable | https://downloads.example.com/1.2.0.zip
1.3.0-rc.1  | 2026-04-02 | beta   | https://downloads.example.com/1.3.0-rc.1.zip
```

- Every line is trimmed of ASCII whitespace (CRLF files work). Blank lines and
  lines starting with `#` are ignored.
- Every other line has exactly four `|`-separated fields, each trimmed:
  version, date, channel (`stable` or `beta`, lowercase only), URL.
- A `stable` release must not have a prerelease version.
- Any problem on a line throws `.invalidManifest(line:reason:)` with the
  1-based line number of the offending line, except a version with the same
  precedence as an earlier line (so `1.0.0` and `1.0.0+rebuild` clash), which
  throws `.duplicateVersion`.
- `releases` is sorted by version, newest first.
- `latest(for: .stable)` is the newest stable release; `latest(for: .beta)` is
  the newest release of *either* channel (beta users also receive stable
  builds). Both return `nil` when nothing matches.
- `release(for:)` finds a release by version precedence.
