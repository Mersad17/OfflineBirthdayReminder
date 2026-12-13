import {
  isMilestone,
  nextSummaryTime,
  onThisDayKeys,
  startOfWeek,
  weeklyProgress,
  yearsAt,
} from "../engagement";

// Wednesday 16 Dec 2026, 12:00 local time
const NOW = new Date(2026, 11, 16, 12, 0);

function talk(contactId: string, y: number, m: number, d: number) {
  return { contactId, happenedAt: new Date(y, m - 1, d, 10, 0) };
}

describe("startOfWeek", () => {
  it("goes back to Monday", () => {
    expect(startOfWeek(NOW)).toEqual(new Date(2026, 11, 14));
  });

  it("treats Sunday as the end of the week, not the start", () => {
    expect(startOfWeek(new Date(2026, 11, 20, 23, 0))).toEqual(new Date(2026, 11, 14));
  });
});

describe("weeklyProgress", () => {
  it("counts different people this week, not talks", () => {
    const result = weeklyProgress(
      [talk("ana", 2026, 12, 14), talk("ana", 2026, 12, 15), talk("ben", 2026, 12, 16)],
      10,
      NOW
    );
    expect(result.peopleThisWeek).toBe(2);
    expect(result.goal).toBe(3);
  });

  it("counts weeks in a row", () => {
    const result = weeklyProgress(
      [talk("ana", 2026, 12, 15), talk("ben", 2026, 12, 9), talk("ana", 2026, 12, 1)],
      10,
      NOW
    );
    expect(result.streakWeeks).toBe(3);
    expect(result.streakAtRisk).toBe(false);
  });

  it("stops at the first week without a talk", () => {
    const result = weeklyProgress(
      [talk("ana", 2026, 12, 15), talk("ben", 2026, 11, 25)],
      10,
      NOW
    );
    expect(result.streakWeeks).toBe(1);
  });

  it("keeps the streak alive, but at risk, when this week has no talk yet", () => {
    const result = weeklyProgress([talk("ana", 2026, 12, 9), talk("ana", 2026, 12, 2)], 10, NOW);
    expect(result.peopleThisWeek).toBe(0);
    expect(result.streakWeeks).toBe(2);
    expect(result.streakAtRisk).toBe(true);
  });

  it("has no streak after a full empty week", () => {
    const result = weeklyProgress([talk("ana", 2026, 12, 1)], 10, NOW);
    expect(result.streakWeeks).toBe(0);
    expect(result.streakAtRisk).toBe(false);
  });

  it("keeps the goal reachable with few people", () => {
    expect(weeklyProgress([], 2, NOW).goal).toBe(2);
    expect(weeklyProgress([], 0, NOW).goal).toBe(1);
  });

  it("ignores talks dated in the future", () => {
    const result = weeklyProgress([talk("ana", 2027, 1, 20)], 10, NOW);
    expect(result.streakWeeks).toBe(0);
  });

  it("works across the new year", () => {
    const result = weeklyProgress(
      [talk("ana", 2027, 1, 5), talk("ana", 2026, 12, 29), talk("ana", 2026, 12, 22)],
      10,
      new Date(2027, 0, 6, 12, 0)
    );
    expect(result.streakWeeks).toBe(3);
  });
});

describe("yearsAt", () => {
  it("gives the age a birthday celebrates", () => {
    expect(yearsAt(1, "1996-12-20", "2026-12-20")).toBe(30);
  });

  it("gives the years an anniversary celebrates", () => {
    expect(yearsAt(2, "2016-06-01", "2027-06-01")).toBe(11);
  });

  it("returns null for other events, missing or unlikely years", () => {
    expect(yearsAt(3, "1996-12-20", "2026-12-20")).toBeNull();
    expect(yearsAt(1, "2026-12-20", "2026-12-20")).toBeNull();
    expect(yearsAt(1, "1604-12-20", "2026-12-20")).toBeNull();
    expect(yearsAt(1, "bad", "2026-12-20")).toBeNull();
  });
});

describe("isMilestone", () => {
  it("marks round birthdays, 1 and 18", () => {
    expect([1, 18, 10, 30, 50, 100].every((y) => isMilestone(1, y))).toBe(true);
    expect([2, 17, 21, 35].some((y) => isMilestone(1, y))).toBe(false);
  });

  it("marks anniversaries at 1 and every 5 years", () => {
    expect([1, 5, 10, 25, 50].every((y) => isMilestone(2, y))).toBe(true);
    expect([2, 7, 12].some((y) => isMilestone(2, y))).toBe(false);
  });

  it("never marks other events or unknown years", () => {
    expect(isMilestone(3, 10)).toBe(false);
    expect(isMilestone(1, null)).toBe(false);
  });
});

describe("onThisDayKeys", () => {
  it("returns today's month and day", () => {
    expect(onThisDayKeys(NOW)).toEqual(["12-16"]);
  });

  it("includes Feb 29 on Feb 28 of a normal year", () => {
    expect(onThisDayKeys(new Date(2027, 1, 28))).toEqual(["02-28", "02-29"]);
    expect(onThisDayKeys(new Date(2028, 1, 28))).toEqual(["02-28"]);
  });
});

describe("nextSummaryTime", () => {
  it("picks the coming Sunday at 18:00", () => {
    expect(nextSummaryTime(NOW)).toEqual(new Date(2026, 11, 20, 18, 0));
  });

  it("uses today when it is Sunday before 18:00", () => {
    expect(nextSummaryTime(new Date(2026, 11, 20, 9, 0))).toEqual(new Date(2026, 11, 20, 18, 0));
  });

  it("moves to next Sunday once 18:00 has passed", () => {
    expect(nextSummaryTime(new Date(2026, 11, 20, 18, 0))).toEqual(new Date(2026, 11, 27, 18, 0));
  });
});
