// When does a reminder fire? This is the logic behind every scheduled
// notification (see src/reminders/notificationSync.ts).
jest.mock("../../db/client", () => ({ db: {} }));
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  AndroidImportance: {},
  AndroidNotificationVisibility: {},
}));

import { buildReminderContent, nextReminderSendAt } from "../notificationSync";

type EventRow = Parameters<typeof nextReminderSendAt>[1];
type ReminderInput = Parameters<typeof nextReminderSendAt>[0];

function event(overrides: Partial<EventRow> = {}): EventRow {
  return {
    id: "event-1",
    contactId: "contact-1",
    title: "Birthday",
    type: 1,
    startDate: "1990-12-20",
    startTime: null,
    isRecurring: true,
    ...overrides,
  } as EventRow;
}

function reminder(overrides: Partial<ReminderInput> = {}): ReminderInput {
  return {
    daysBefore: 0,
    timeOfDay: "09:00",
    absoluteDatetime: null,
    sendAt: null,
    ...overrides,
  };
}

// "Now" for every test: 13 Dec 2026, 12:00 local time
const NOW = new Date(2026, 11, 13, 12, 0, 0);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("yearly events (birthdays)", () => {
  it("fires on the day at the chosen time", () => {
    expect(nextReminderSendAt(reminder(), event(), NOW)).toEqual({
      sendAt: new Date(2026, 11, 20, 9, 0),
      eventDate: "2026-12-20",
    });
  });

  it("fires the chosen number of days before", () => {
    const result = nextReminderSendAt(reminder({ daysBefore: 3, timeOfDay: "18:30" }), event(), NOW);
    expect(result?.sendAt).toEqual(new Date(2026, 11, 17, 18, 30));
    expect(result?.eventDate).toBe("2026-12-20");
  });

  it("moves to next year when this year's reminder time has passed", () => {
    // Birthday is in 7 days, but a 10-days-before reminder was due 3 days ago
    const result = nextReminderSendAt(reminder({ daysBefore: 10 }), event(), NOW);
    expect(result?.sendAt).toEqual(new Date(2027, 11, 10, 9, 0));
    expect(result?.eventDate).toBe("2027-12-20");
  });

  it("moves to next year when today's reminder time has already passed", () => {
    const result = nextReminderSendAt(reminder(), event({ startDate: "1990-12-13" }), NOW);
    expect(result?.eventDate).toBe("2027-12-13");
  });

  it("still fires today when today's reminder time is later", () => {
    const result = nextReminderSendAt(
      reminder({ timeOfDay: "20:00" }),
      event({ startDate: "1990-12-13" }),
      NOW
    );
    expect(result?.sendAt).toEqual(new Date(2026, 11, 13, 20, 0));
  });

  it("crosses into the previous month or year when needed", () => {
    // Event on 2 Jan, reminder 5 days before falls on 28 Dec
    const result = nextReminderSendAt(reminder({ daysBefore: 5 }), event({ startDate: "1990-01-02" }), NOW);
    expect(result?.sendAt).toEqual(new Date(2026, 11, 28, 9, 0));
    expect(result?.eventDate).toBe("2027-01-02");
  });

  it("uses Feb 28 for a Feb 29 birthday in a normal year", () => {
    const result = nextReminderSendAt(reminder(), event({ startDate: "2000-02-29" }), NOW);
    expect(result?.eventDate).toBe("2027-02-28");
  });

  it("falls back to 09:00 when the time is missing or broken", () => {
    expect(nextReminderSendAt(reminder({ timeOfDay: null }), event(), NOW)?.sendAt).toEqual(
      new Date(2026, 11, 20, 9, 0)
    );
    expect(nextReminderSendAt(reminder({ timeOfDay: "25:99" }), event(), NOW)?.sendAt).toEqual(
      new Date(2026, 11, 20, 9, 0)
    );
  });

  it("does not fire before an event that starts in a later year", () => {
    const result = nextReminderSendAt(reminder(), event({ startDate: "2028-06-01" }), NOW);
    expect(result?.eventDate).toBe("2028-06-01");
  });

  it("returns null for a broken event date", () => {
    expect(nextReminderSendAt(reminder(), event({ startDate: "oops" }), NOW)).toBeNull();
  });
});

describe("one-off events", () => {
  it("fires once, before the event", () => {
    const result = nextReminderSendAt(
      reminder({ daysBefore: 1 }),
      event({ isRecurring: false, startDate: "2026-12-20", startTime: "15:00" }),
      NOW
    );
    expect(result?.sendAt).toEqual(new Date(2026, 11, 19, 9, 0));
    expect(result?.eventDate).toBe("2026-12-20");
  });

  it("returns null once the event is in the past", () => {
    const result = nextReminderSendAt(
      reminder(),
      event({ isRecurring: false, startDate: "2026-01-10" }),
      NOW
    );
    expect(result).toBeNull();
  });
});

describe("reminders at an exact moment", () => {
  it("fires at that moment when it is in the future", () => {
    const at = new Date(2026, 11, 25, 8, 15);
    const result = nextReminderSendAt(
      reminder({ daysBefore: null, absoluteDatetime: at.toISOString() as any }),
      event(),
      NOW
    );
    expect(result?.sendAt).toEqual(at);
  });

  it("returns null when that moment has passed", () => {
    const at = new Date(2026, 11, 1, 8, 15);
    const result = nextReminderSendAt(
      reminder({ daysBefore: null, absoluteDatetime: at.toISOString() as any }),
      event(),
      NOW
    );
    expect(result).toBeNull();
  });
});

describe("gift ideas in birthday reminders", () => {
  type Row = Parameters<typeof buildReminderContent>[0];

  function row(type: number): Row {
    return {
      eventRow: event({ type }),
      contactRow: { firstName: "Anna", lastName: "", phone: null },
      reminderRow: { id: "reminder-1" },
    } as unknown as Row;
  }

  it("adds the ideas a week before the birthday", () => {
    const content = buildReminderContent(row(1), new Date(2026, 11, 13, 9), "2026-12-20", [
      "Book",
      "Tea",
    ]);
    expect(content.body).toContain("\n🎁 Gift ideas: Book, Tea");
  });

  it("leaves them out on the day itself", () => {
    const content = buildReminderContent(row(1), new Date(2026, 11, 20, 9), "2026-12-20", ["Book"]);
    expect(content.body).not.toContain("🎁");
  });

  it("leaves them out for other kinds of events", () => {
    const content = buildReminderContent(row(4), new Date(2026, 11, 13, 9), "2026-12-20", ["Book"]);
    expect(content.body).not.toContain("🎁");
  });

  it("changes nothing when there are no ideas", () => {
    const content = buildReminderContent(row(1), new Date(2026, 11, 13, 9), "2026-12-20");
    expect(content.body).not.toContain("\n");
  });
});
