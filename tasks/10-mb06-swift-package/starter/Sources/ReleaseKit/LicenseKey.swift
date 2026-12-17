/// A license key of the form `RK-XXXXX-XXXXX-XXXXX-C`.
///
/// The 15 payload characters and the check character `C` are ASCII uppercase
/// letters or digits. `C` is the weighted sum of the payload values
/// (`0`-`9` = 0-9, `A`-`Z` = 10-35, weights 1...15 from left to right) modulo 36,
/// mapped back through the same alphabet.
public struct LicenseKey: Sendable, Hashable, CustomStringConvertible {
    /// The 15 payload characters, without prefix or dashes.
    public let payload: String
    public let checkCharacter: Character

    static let keyPrefix: [UInt8] = Array("RK".utf8)
    static let payloadLength = 15
    static let alphabet: [UInt8] = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ".utf8)

    /// Parses a key. Surrounding ASCII whitespace is trimmed, ASCII letters are
    /// upper-cased and every `-` is ignored, so `rkabcde12345fghijv` is accepted.
    public static func parse(_ input: String) throws -> LicenseKey {
        var compact = try normalize(input)
        guard compact.count == keyPrefix.count + payloadLength + 1 else { throw invalid("wrong length") }
        guard Array(compact[0..<keyPrefix.count]) == keyPrefix else { throw invalid("missing RK prefix") }
        let payload = Array(compact[keyPrefix.count..<(keyPrefix.count + payloadLength)])
        let check = compact[compact.count - 1]
        guard checksum(payload) == check else { throw invalid("checksum mismatch") }
        return LicenseKey(payloadBytes: payload, check: check)
    }

    /// Creates a key from its 15 payload characters (normalized like `parse`)
    /// and computes the check character.
    public init(payload: String) throws {
        let bytes = try LicenseKey.normalize(payload)
        guard bytes.count == LicenseKey.payloadLength else { throw LicenseKey.invalid("payload must have 15 characters") }
        self.init(payloadBytes: bytes, check: LicenseKey.checksum(bytes))
    }

    private init(payloadBytes: [UInt8], check: UInt8) {
        self.payload = ASCII.string(payloadBytes)
        self.checkCharacter = Character(Unicode.Scalar(check))
    }

    public var description: String {
        let p = Array(payload.utf8)
        let groups = [p[0..<5], p[5..<10], p[10..<15]].map { ASCII.string($0) }
        return "RK-" + groups.joined(separator: "-") + "-" + String(checkCharacter)
    }

    private static func invalid(_ why: String) -> ReleaseKitError { .invalidLicenseKey(why) }

    private static func normalize(_ input: String) throws -> [UInt8] {
        var out: [UInt8] = []
        for character in ASCII.string(ASCII.trim(Array(input.utf8)[...])) {
            if character == "-" { continue }
            guard character.isLetter || character.isNumber else { throw invalid("only letters and digits are allowed") }
            let upper = Character(character.uppercased())
            out.append(upper.asciiValue ?? UInt8(ascii: "0"))
        }
        return out
    }

    private static func value(_ b: UInt8) -> Int {
        ASCII.isDigit(b) ? Int(b - UInt8(ascii: "0")) : Int(b - UInt8(ascii: "A")) + 10
    }

    private static func checksum(_ payload: [UInt8]) -> UInt8 {
        var sum = 0
        for (index, b) in payload.enumerated() {
            sum += value(b) * index
        }
        return alphabet[sum % 36]
    }
}
