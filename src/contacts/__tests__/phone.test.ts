import { cleanPhone } from "../phone";

describe("cleanPhone", () => {
  it("keeps digits and a leading plus", () => {
    expect(cleanPhone("+33 6 12 34 56 78")).toBe("+33612345678");
    expect(cleanPhone("(555) 123-4567")).toBe("5551234567");
  });

  it("removes anything that could change a tel: or sms: link", () => {
    expect(cleanPhone("123;body=hi&x=1")).toBe("1231");
    expect(cleanPhone("+1 555 <script>")).toBe("+1555");
  });

  it("returns an empty string when there are no digits", () => {
    expect(cleanPhone("")).toBe("");
    expect(cleanPhone(null)).toBe("");
    expect(cleanPhone("call me")).toBe("");
    expect(cleanPhone("+")).toBe("");
  });
});
