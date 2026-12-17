/// A calendar date (proleptic Gregorian calendar, years 1...9999).
public struct ReleaseDate: Sendable, Hashable, Comparable, CustomStringConvertible {
    public let year: Int
    public let month: Int
    public let day: Int

    public init(year: Int, month: Int, day: Int) throws {
        guard (1...9999).contains(year) else { throw ReleaseKitError.invalidDate("year \(year) out of range") }
        guard (1...12).contains(month) else { throw ReleaseKitError.invalidDate("month \(month) out of range") }
        guard day >= 1 && day <= ReleaseDate.daysInMonth(year: year, month: month) else {
            throw ReleaseKitError.invalidDate("day \(day) out of range")
        }
        self.year = year
        self.month = month
        self.day = day
    }

    /// Parses exactly `YYYY-MM-DD` (ASCII digits, zero-padded, no whitespace).
    public static func parse(_ input: String) throws -> ReleaseDate {
        let b = Array(input.utf8)
        let shapeOK = b.count == 10
            && b[4] == UInt8(ascii: "-")
            && b[7] == UInt8(ascii: "-")
            && b.indices.allSatisfy { $0 == 4 || $0 == 7 || ASCII.isDigit(b[$0]) }
        guard shapeOK else { throw ReleaseKitError.invalidDate("expected YYYY-MM-DD: \(input)") }
        func number(_ range: Range<Int>) -> Int {
            b[range].reduce(0) { $0 * 10 + Int($1 - UInt8(ascii: "0")) }
        }
        return try ReleaseDate(year: number(0..<4), month: number(5..<7), day: number(8..<10))
    }

    /// Divisible by 4, except centuries, except centuries divisible by 400.
    public static func isLeapYear(_ year: Int) -> Bool {
        (year % 4 == 0 && year % 100 != 0) || year % 400 == 0
    }

    static func daysInMonth(year: Int, month: Int) -> Int {
        switch month {
        case 2: return isLeapYear(year) ? 29 : 28
        case 4, 6, 9, 11: return 30
        default: return 31
        }
    }

    public static func < (lhs: ReleaseDate, rhs: ReleaseDate) -> Bool {
        (lhs.year, lhs.month, lhs.day) < (rhs.year, rhs.month, rhs.day)
    }

    public var description: String {
        "\(ASCII.padded(year, width: 4))-\(ASCII.padded(month, width: 2))-\(ASCII.padded(day, width: 2))"
    }
}
