import {
  buildBirthdayCalendar,
  countExportable,
  escapeText,
  foldLine,
} from "../ics";

const options = {
  now: new Date(Date.UTC(2026, 11, 14, 9, 5, 7)),
  calendarName: "Birthdays",
  titleFor: (name: string) => `${name}'s birthday`,
};

const bytes = (text: string) => new TextEncoder().encode(text).length;

function unfold(ics: string) {
  return ics.replace(/\r\n /g, "");
}

describe("escapeText", () => {
  it("escapes the special characters", () => {
    expect(escapeText("a\\b;c,d\ne")).toBe("a\\\\b\;c\\,d\\ne");
    expect(escapeText("one\r\ntwo")).toBe("one\\ntwo");
  });
});

describe("foldLine", () => {
  it("keeps short lines as they are", () => {
    expect(foldLine("SUMMARY:Hi")).toBe("SUMMARY:Hi");
  });

  it("folds long lines at 75 bytes", () => {
    const folded = foldLine("X".repeat(200));
    const pieces = folded.split("\r\n");
    expect(pieces[0]).toHaveLength(75);
    for (const piece of pieces.slice(1)) {
      expect(piece.startsWith(" ")).toBe(true);
      expect(bytes(piece)).toBeLessThanOrEqual(75);
    }
    expect(folded.replace(/\r\n /g, "")).toBe("X".repeat(200));
  });

  it("never splits a letter or emoji in half", () => {
    const text = "SUMMARY:" + "é🎂".repeat(40);
    const folded = foldLine(text);
    for (const piece of folded.split("\r\n")) {
      expect(bytes(piece)).toBeLessThanOrEqual(75);
      expect(piece).not.toContain("�");
    }
    expect(folded.replace(/\r\n /g, "")).toBe(text);
  });
});

describe("buildBirthdayCalendar", () => {
  it("makes a yearly all-day event for each birthday", () => {
    const ics = buildBirthdayCalendar(
      [{ id: "abc-1", name: "Anna", birthday: "1990-05-17" }],
      options
    );
    const text = unfold(ics);

    expect(text.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
    expect(text.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).toContain("UID:birthday-abc-1@birthdayly");
    expect(text).toContain("DTSTAMP:20261214T090507Z");
    expect(text).toContain("DTSTART;VALUE=DATE:19900517");
    expect(text).toContain("DTEND;VALUE=DATE:19900518");
    expect(text).toContain("RRULE:FREQ=YEARLY\r\n");
    expect(text).toContain("SUMMARY:Anna's birthday");
  });

  it("uses only CRLF line endings", () => {
    const ics = buildBirthdayCalendar([{ id: 1, name: "A", birthday: "2000-01-01" }], options);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
  });

  it("puts Feb 29 birthdays on the last day of February", () => {
    const text = unfold(
      buildBirthdayCalendar([{ id: 2, name: "Leo", birthday: "1992-02-29" }], options)
    );
    expect(text).toContain("DTSTART;VALUE=DATE:19920229");
    expect(text).toContain("DTEND;VALUE=DATE:19920301");
    expect(text).toContain("RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1");
  });

  it("ends a Dec 31 birthday on Jan 1 of the next year", () => {
    const text = unfold(
      buildBirthdayCalendar([{ id: 3, name: "Max", birthday: "1985-12-31" }], options)
    );
    expect(text).toContain("DTEND;VALUE=DATE:19860101");
  });

  it("escapes names so they can't break the file", () => {
    const text = unfold(
      buildBirthdayCalendar(
        [{ id: 4, name: "Bob, Jr.;\nEND:VCALENDAR", birthday: "1970-03-03" }],
        options
      )
    );
    expect(text).toContain("SUMMARY:Bob\\, Jr.\;\\nEND:VCALENDAR's birthday");
    expect(text.match(/^END:VCALENDAR/gm)).toHaveLength(1);
  });

  it("keeps odd characters out of the event id", () => {
    const text = unfold(
      buildBirthdayCalendar([{ id: "a b\r\nX:1", name: "Z", birthday: "1999-09-09" }], options)
    );
    expect(text).toContain("UID:birthday-abX1@birthdayly");
  });

  it("skips missing and impossible dates", () => {
    const people = [
      { id: 1, name: "Ok", birthday: "2001-07-04" },
      { id: 2, name: "Bad month", birthday: "2001-13-01" },
      { id: 3, name: "Feb 30", birthday: "2001-02-30" },
      { id: 4, name: "No leap", birthday: "2001-02-29" },
      { id: 5, name: "Text", birthday: "soon" },
      { id: 6, name: "Empty", birthday: "" },
    ];
    const text = buildBirthdayCalendar(people, options);
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(countExportable(people)).toBe(1);
  });

  it("still makes a valid file when nobody has a birthday", () => {
    const text = buildBirthdayCalendar([], options);
    expect(text).toContain("BEGIN:VCALENDAR");
    expect(text).toContain("END:VCALENDAR");
    expect(text).not.toContain("VEVENT");
  });
});
