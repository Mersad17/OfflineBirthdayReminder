// src/contacts/phone.ts
/** Keeps digits and a leading "+" so the number works in tel: and sms: links. */
export function cleanPhone(phone?: string | null) {
  const raw = (phone ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return (raw.startsWith("+") ? "+" : "") + digits;
}
