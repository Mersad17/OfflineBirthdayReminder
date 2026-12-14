import {
  cleanGiftText,
  Gift,
  GIFT_TEXT_MAX,
  giftIdeasList,
  giftStatusFromType,
  nextGiftStatus,
  sortGifts,
  wantsGiftHint,
} from "../gifts";

function gift(id: string, status: Gift["status"], day: number): Gift {
  return { id, contactId: "c", text: id, status, createdAt: new Date(2026, 0, day) };
}

describe("gift status", () => {
  it("reads the stored memory types", () => {
    expect(giftStatusFromType("gift_idea")).toBe("idea");
    expect(giftStatusFromType("gift_bought")).toBe("bought");
    expect(giftStatusFromType("gift_given")).toBe("given");
    expect(giftStatusFromType("note")).toBeNull();
  });

  it("goes idea → bought → given → idea", () => {
    expect(nextGiftStatus("idea")).toBe("bought");
    expect(nextGiftStatus("bought")).toBe("given");
    expect(nextGiftStatus("given")).toBe("idea");
  });
});

describe("sortGifts", () => {
  it("shows ideas first, then bought, then given, oldest first", () => {
    const sorted = sortGifts([
      gift("given", "given", 1),
      gift("idea-new", "idea", 5),
      gift("bought", "bought", 2),
      gift("idea-old", "idea", 3),
    ]);
    expect(sorted.map((g) => g.id)).toEqual(["idea-old", "idea-new", "bought", "given"]);
  });
});

describe("cleanGiftText", () => {
  it("trims and squeezes spaces", () => {
    expect(cleanGiftText("  a   red\n scarf ")).toBe("a red scarf");
  });

  it("refuses empty text", () => {
    expect(cleanGiftText("   \n ")).toBeNull();
  });

  it("cuts very long text", () => {
    expect(cleanGiftText("x".repeat(500))).toHaveLength(GIFT_TEXT_MAX);
  });
});

describe("wantsGiftHint", () => {
  it("is for birthday reminders 1 to 14 days before", () => {
    expect(wantsGiftHint(1, 7)).toBe(true);
    expect(wantsGiftHint(1, 1)).toBe(true);
    expect(wantsGiftHint(1, 14)).toBe(true);
  });

  it("is not for the day itself, far-off reminders or other events", () => {
    expect(wantsGiftHint(1, 0)).toBe(false);
    expect(wantsGiftHint(1, 15)).toBe(false);
    expect(wantsGiftHint(2, 7)).toBe(false);
    expect(wantsGiftHint(null, 7)).toBe(false);
  });
});

describe("giftIdeasList", () => {
  it("lists up to three ideas", () => {
    expect(giftIdeasList(["Book"])).toBe("Book");
    expect(giftIdeasList(["Book", "Tea", "Socks"])).toBe("Book, Tea, Socks");
    expect(giftIdeasList(["Book", "Tea", "Socks", "Mug", "Pen"])).toBe("Book, Tea, Socks +2");
  });
});
