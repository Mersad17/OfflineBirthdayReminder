import i18n from "../../i18n";
import en from "../../i18n/locales/en/notify.json";
import fr from "../../i18n/locales/fr/notify.json";
import sq from "../../i18n/locales/sq/notify.json";
import {
  EVENT_ANNIVERSARY,
  EVENT_BIRTHDAY,
  pickTemplateNumber,
  WISH_TEMPLATE_COUNT,
  wishTemplateKey,
} from "../wishTemplates";

const TODAY = new Date(2026, 11, 14);

describe("the message texts", () => {
  it.each([
    ["en", en],
    ["fr", fr],
    ["sq", sq],
  ])("%s has every numbered template, each with the name in it", (_, file) => {
    const templates = file.wishTemplates as Record<string, unknown>;
    for (const kind of ["birthday", "anniversary"] as const) {
      const list = templates[kind] as Record<string, string>;
      const expected = Array.from({ length: WISH_TEMPLATE_COUNT[kind] }, (_, i) => String(i + 1));
      expect(Object.keys(list).sort()).toEqual(expected.sort());
      for (const text of Object.values(list)) expect(text).toContain("{{name}}");
      expect(templates[`${kind}NoName`]).toEqual(expect.any(String));
      expect(templates[`${kind}NoName`]).not.toContain("{{");
    }
  });
});

describe("wishTemplateKey", () => {
  it("picks a birthday or anniversary message", () => {
    expect(wishTemplateKey("Anna", EVENT_BIRTHDAY, TODAY)).toMatch(
      /^notify:wishTemplates\.birthday\.[1-6]$/
    );
    expect(wishTemplateKey("Anna", EVENT_ANNIVERSARY, TODAY)).toMatch(
      /^notify:wishTemplates\.anniversary\.[1-4]$/
    );
  });

  it("has no message for other events", () => {
    expect(wishTemplateKey("Anna", 4, TODAY)).toBeNull();
    expect(wishTemplateKey("Anna", null, TODAY)).toBeNull();
  });

  it("uses a message without a name when the name is empty", () => {
    expect(wishTemplateKey("  ", EVENT_BIRTHDAY, TODAY)).toBe("notify:wishTemplates.birthdayNoName");
  });

  it("gives the same person the same message all year", () => {
    const morning = wishTemplateKey("Anna", EVENT_BIRTHDAY, new Date(2026, 0, 1));
    expect(wishTemplateKey("anna ", EVENT_BIRTHDAY, new Date(2026, 11, 31))).toBe(morning);
  });

  it("varies between people and years", () => {
    const names = ["Anna", "Ben", "Chloé", "Dritan", "Elif", "Farid", "Gent", "Hana", "Ilir", "Jon"];
    const keys = new Set(names.map((name) => wishTemplateKey(name, EVENT_BIRTHDAY, TODAY)));
    expect(keys.size).toBeGreaterThan(2);

    const years = new Set(
      [2026, 2027, 2028, 2029, 2030, 2031].map((year) =>
        wishTemplateKey("Anna", EVENT_BIRTHDAY, new Date(year, 5, 1))
      )
    );
    expect(years.size).toBeGreaterThan(1);
  });
});

describe("pickTemplateNumber", () => {
  it("always gives a number from 1 to count and uses them all", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) {
      const number = pickTemplateNumber(6, `seed-${i}`);
      expect(number).toBeGreaterThanOrEqual(1);
      expect(number).toBeLessThanOrEqual(6);
      seen.add(number);
    }
    expect(seen.size).toBe(6);
  });
});

describe("the finished message", () => {
  it.each(["en", "fr", "sq"])("fills in the name in %s", async (language) => {
    await i18n.changeLanguage(language);
    for (let number = 1; number <= WISH_TEMPLATE_COUNT.birthday; number += 1) {
      const text = i18n.t(`notify:wishTemplates.birthday.${number}`, { name: "Anna" });
      expect(text).toContain("Anna");
      expect(text).not.toContain("{{");
    }
  });

  afterAll(() => i18n.changeLanguage("en"));
});
