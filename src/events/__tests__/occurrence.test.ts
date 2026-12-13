import {
  anniversaryInYear,
  daysBetweenYMD,
  nextOccurrenceYMD,
  parseYMD,
  previousOccurrenceYMD,
  toYMD,
} from "../occurrence";

describe("parseYMD", () => {
  it("reads a date and ignores a time after it", () => {
    expect(parseYMD("1990-07-15")).toEqual({ year: 1990, month: 7, day: 15 });
    expect(parseYMD("1990-07-15T10:30:00Z")).toEqual({ year: 1990, month: 7, day: 15 });
  });

  it("returns null for missing or broken dates", () => {
    expect(parseYMD(null)).toBeNull();
    expect(parseYMD("")).toBeNull();
    expect(parseYMD("15/07/1990")).toBeNull();
    expect(parseYMD("1990-13-01")).toBeNull();
    expect(parseYMD("1990-00-10")).toBeNull();
    expect(parseYMD("1990-05-32")).toBeNull();
  });
});

describe("toYMD", () => {
  it("uses the phone's local calendar day", () => {
    expect(toYMD(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("anniversaryInYear", () => {
  it("keeps the same day in a normal year", () => {
    expect(anniversaryInYear(7, 15, 2027)).toBe("2027-07-15");
  });

  it("moves Feb 29 to Feb 28 when the year has no Feb 29", () => {
    expect(anniversaryInYear(2, 29, 2027)).toBe("2027-02-28");
    expect(anniversaryInYear(2, 29, 2100)).toBe("2100-02-28");
  });

  it("keeps Feb 29 in leap years", () => {
    expect(anniversaryInYear(2, 29, 2028)).toBe("2028-02-29");
    expect(anniversaryInYear(2, 29, 2000)).toBe("2000-02-29");
  });
});

describe("nextOccurrenceYMD", () => {
  it("returns this year's date when it is still ahead", () => {
    expect(nextOccurrenceYMD("1990-12-20", true, "2026-12-13")).toBe("2026-12-20");
  });

  it("counts today as the next occurrence", () => {
    expect(nextOccurrenceYMD("1990-12-13", true, "2026-12-13")).toBe("2026-12-13");
  });

  it("moves to next year once the date has passed", () => {
    expect(nextOccurrenceYMD("1990-03-01", true, "2026-12-13")).toBe("2027-03-01");
  });

  it("handles a Feb 29 birthday", () => {
    expect(nextOccurrenceYMD("2000-02-29", true, "2026-12-13")).toBe("2027-02-28");
    expect(nextOccurrenceYMD("2000-02-29", true, "2027-12-13")).toBe("2028-02-29");
  });

  it("returns the original date for a one-off event, even in the past", () => {
    expect(nextOccurrenceYMD("2020-05-01", false, "2026-12-13")).toBe("2020-05-01");
  });

  it("returns null for a broken date", () => {
    expect(nextOccurrenceYMD("not a date", true, "2026-12-13")).toBeNull();
  });
});

describe("previousOccurrenceYMD", () => {
  it("returns the last date strictly before the given day", () => {
    expect(previousOccurrenceYMD("1990-03-01", "2026-12-13")).toBe("2026-03-01");
    expect(previousOccurrenceYMD("1990-12-13", "2026-12-13")).toBe("2025-12-13");
    expect(previousOccurrenceYMD("1990-12-20", "2026-12-13")).toBe("2025-12-20");
  });
});

describe("daysBetweenYMD", () => {
  it("counts whole days, positive when the second date is later", () => {
    expect(daysBetweenYMD("2026-12-13", "2026-12-20")).toBe(7);
    expect(daysBetweenYMD("2026-12-20", "2026-12-13")).toBe(-7);
    expect(daysBetweenYMD("2026-12-13", "2026-12-13")).toBe(0);
  });

  it("crosses years and leap days correctly", () => {
    expect(daysBetweenYMD("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetweenYMD("2028-02-28", "2028-03-01")).toBe(2);
  });

  it("is not thrown off by daylight saving changes", () => {
    expect(daysBetweenYMD("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetweenYMD("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("returns 0 for broken dates", () => {
    expect(daysBetweenYMD("bad", "2026-12-13")).toBe(0);
  });
});
