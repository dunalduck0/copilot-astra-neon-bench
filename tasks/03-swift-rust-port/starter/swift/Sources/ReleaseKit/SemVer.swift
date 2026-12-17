/// A semantic version `MAJOR.MINOR.PATCH[-prerelease][+build]` (SemVer 2.0).
///
/// Equality, hashing and ordering all follow SemVer precedence, so build
/// metadata is ignored by `==`, `hash(into:)` and `<`. It is kept for display.
public struct SemVer: Sendable, Hashable, Comparable, CustomStringConvertible {
    public var major: UInt64
    public var minor: UInt64
    public var patch: UInt64
    public var prerelease: [String]
    public var build: [String]

    public init(major: UInt64, minor: UInt64, patch: UInt64, prerelease: [String] = [], build: [String] = []) {
        self.major = major
        self.minor = minor
        self.patch = patch
        self.prerelease = prerelease
        self.build = build
    }

    /// Strict parser: no surrounding whitespace, no `v` prefix, ASCII only,
    /// no leading zeros in numeric components or numeric prerelease identifiers,
    /// no empty identifiers, and every component must fit in `UInt64`.
    public static func parse(_ input: String) throws -> SemVer {
        func fail(_ why: String) -> ReleaseKitError { .invalidVersion("\(why): \(input)") }
        let bytes = Array(input.utf8)
        if bytes.isEmpty { throw fail("empty version") }
        if bytes.contains(where: { $0 >= 0x80 }) { throw fail("non-ASCII character") }

        var rest = bytes[...]
        var buildPart: ArraySlice<UInt8>?
        if let plus = rest.firstIndex(of: UInt8(ascii: "+")) {
            buildPart = rest[(plus + 1)...]
            rest = rest[..<plus]
        }
        var prereleasePart: ArraySlice<UInt8>?
        if let dash = rest.firstIndex(of: UInt8(ascii: "-")) {
            prereleasePart = rest[(dash + 1)...]
            rest = rest[..<dash]
        }

        let parts = rest.split(separator: UInt8(ascii: "."), omittingEmptySubsequences: false)
        guard parts.count == 3 else { throw fail("expected MAJOR.MINOR.PATCH") }
        guard let major = numericComponent(parts[0]) else { throw fail("invalid major component") }
        guard let minor = numericComponent(parts[1]) else { throw fail("invalid minor component") }
        guard let patch = numericComponent(parts[2]) else { throw fail("invalid patch component") }

        var prerelease: [String] = []
        if let part = prereleasePart {
            guard let ids = identifiers(part, rejectLeadingZeros: true) else { throw fail("invalid prerelease") }
            prerelease = ids
        }
        var build: [String] = []
        if let part = buildPart {
            guard let ids = identifiers(part, rejectLeadingZeros: false) else { throw fail("invalid build metadata") }
            build = ids
        }
        return SemVer(major: major, minor: minor, patch: patch, prerelease: prerelease, build: build)
    }

    public var isPrerelease: Bool { !prerelease.isEmpty }

    /// `X.Y.Z` -> `(X+1).0.0`; prerelease and build are dropped. Throws on overflow.
    public func bumpingMajor() throws -> SemVer {
        let (next, overflow) = major.addingReportingOverflow(1)
        if overflow { throw ReleaseKitError.invalidVersion("component overflow") }
        return SemVer(major: next, minor: 0, patch: 0)
    }

    /// `X.Y.Z` -> `X.(Y+1).0`; prerelease and build are dropped. Throws on overflow.
    public func bumpingMinor() throws -> SemVer {
        let (next, overflow) = minor.addingReportingOverflow(1)
        if overflow { throw ReleaseKitError.invalidVersion("component overflow") }
        return SemVer(major: major, minor: next, patch: 0)
    }

    /// `X.Y.Z` -> `X.Y.(Z+1)`; prerelease and build are dropped. Throws on overflow.
    public func bumpingPatch() throws -> SemVer {
        let (next, overflow) = patch.addingReportingOverflow(1)
        if overflow { throw ReleaseKitError.invalidVersion("component overflow") }
        return SemVer(major: major, minor: minor, patch: next)
    }

    public var description: String {
        var text = "\(major).\(minor).\(patch)"
        if !prerelease.isEmpty { text += "-" + prerelease.joined(separator: ".") }
        if !build.isEmpty { text += "+" + build.joined(separator: ".") }
        return text
    }

    public static func == (lhs: SemVer, rhs: SemVer) -> Bool {
        compare(lhs, rhs) == 0
    }

    public static func < (lhs: SemVer, rhs: SemVer) -> Bool {
        compare(lhs, rhs) < 0
    }

    public func hash(into hasher: inout Hasher) {
        hasher.combine(major)
        hasher.combine(minor)
        hasher.combine(patch)
        hasher.combine(prerelease)
    }

    // MARK: - Private helpers

    private static func isNumeric<C: Collection>(_ bytes: C) -> Bool where C.Element == UInt8 {
        !bytes.isEmpty && bytes.allSatisfy(ASCII.isDigit)
    }

    private static func numericComponent(_ bytes: ArraySlice<UInt8>) -> UInt64? {
        guard isNumeric(bytes) else { return nil }
        if bytes.count > 1 && bytes.first == UInt8(ascii: "0") { return nil }
        var value: UInt64 = 0
        for b in bytes {
            let (shifted, o1) = value.multipliedReportingOverflow(by: 10)
            let (sum, o2) = shifted.addingReportingOverflow(UInt64(b - UInt8(ascii: "0")))
            if o1 || o2 { return nil }
            value = sum
        }
        return value
    }

    private static func identifiers(_ bytes: ArraySlice<UInt8>, rejectLeadingZeros: Bool) -> [String]? {
        var result: [String] = []
        for ident in bytes.split(separator: UInt8(ascii: "."), omittingEmptySubsequences: false) {
            if ident.isEmpty { return nil }
            if !ident.allSatisfy({ ASCII.isAlphanumeric($0) || $0 == UInt8(ascii: "-") }) { return nil }
            if rejectLeadingZeros && isNumeric(ident) && ident.count > 1 && ident.first == UInt8(ascii: "0") {
                return nil
            }
            result.append(ASCII.string(ident))
        }
        return result
    }

    private static func compareIdentifiers(_ a: String, _ b: String) -> Int {
        let x = Array(a.utf8)
        let y = Array(b.utf8)
        switch (isNumeric(x), isNumeric(y)) {
        case (true, true):
            // Numeric identifiers have no leading zeros, so longer means larger.
            if x.count != y.count { return x.count < y.count ? -1 : 1 }
            return ASCII.compare(x, y)
        case (true, false):
            return -1
        case (false, true):
            return 1
        case (false, false):
            return ASCII.compare(x, y)
        }
    }

    private static func compare(_ lhs: SemVer, _ rhs: SemVer) -> Int {
        if lhs.major != rhs.major { return lhs.major < rhs.major ? -1 : 1 }
        if lhs.minor != rhs.minor { return lhs.minor < rhs.minor ? -1 : 1 }
        if lhs.patch != rhs.patch { return lhs.patch < rhs.patch ? -1 : 1 }
        switch (lhs.prerelease.isEmpty, rhs.prerelease.isEmpty) {
        case (true, true): return 0
        case (true, false): return 1
        case (false, true): return -1
        case (false, false):
            for (a, b) in zip(lhs.prerelease, rhs.prerelease) {
                let order = compareIdentifiers(a, b)
                if order != 0 { return order }
            }
            if lhs.prerelease.count == rhs.prerelease.count { return 0 }
            return lhs.prerelease.count < rhs.prerelease.count ? -1 : 1
        }
    }
}
