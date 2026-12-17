use std::fmt;

use crate::ReleaseKitError;

/// A calendar date in the proleptic Gregorian calendar, years 1..=9999.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct ReleaseDate {
    year: u32,
    month: u32,
    day: u32,
}

impl ReleaseDate {
    pub fn new(year: u32, month: u32, day: u32) -> Result<Self, ReleaseKitError> {
        if !(1..=9999).contains(&year) {
            return Err(ReleaseKitError::InvalidDate(format!("year {year} out of range")));
        }
        if !(1..=12).contains(&month) {
            return Err(ReleaseKitError::InvalidDate(format!("month {month} out of range")));
        }
        if day < 1 || day > days_in_month(year, month) {
            return Err(ReleaseKitError::InvalidDate(format!("day {day} out of range")));
        }
        Ok(Self { year, month, day })
    }

    /// Parses exactly `YYYY-MM-DD`.
    pub fn parse(input: &str) -> Result<Self, ReleaseKitError> {
        let b = input.as_bytes();
        let shape_ok = b.len() == 10
            && b[4] == b'-'
            && b[7] == b'-'
            && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit());
        if !shape_ok {
            return Err(ReleaseKitError::InvalidDate(format!("expected YYYY-MM-DD: {input:?}")));
        }
        let num = |r: std::ops::Range<usize>| b[r].iter().fold(0u32, |acc, c| acc * 10 + u32::from(c - b'0'));
        Self::new(num(0..4), num(5..7), num(8..10))
    }

    pub fn year(&self) -> u32 {
        self.year
    }

    pub fn month(&self) -> u32 {
        self.month
    }

    pub fn day(&self) -> u32 {
        self.day
    }

    pub fn is_leap_year(year: u32) -> bool {
        (year.is_multiple_of(4) && !year.is_multiple_of(100)) || year.is_multiple_of(400)
    }
}

fn days_in_month(year: u32, month: u32) -> u32 {
    match month {
        2 if ReleaseDate::is_leap_year(year) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

impl fmt::Display for ReleaseDate {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{:04}-{:02}-{:02}", self.year, self.month, self.day)
    }
}
