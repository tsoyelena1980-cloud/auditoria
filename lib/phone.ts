import { parsePhoneNumberFromString } from "libphonenumber-js";

export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const parsed = parsePhoneNumberFromString(trimmed, "UZ");
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number;
}

export function formatPhoneInput(raw: string) {
  const trimmed = raw.trimStart();
  if (trimmed.startsWith("+") && !trimmed.startsWith("+998")) return raw;
  const digits = trimmed.replace(/\D/g, "");
  let national = digits.startsWith("998") ? digits.slice(3) : digits;
  national = national.slice(0, 9);
  let out = "+998";
  if (national.length) out += ` ${national.slice(0, 2)}`;
  if (national.length > 2) out += ` ${national.slice(2, 5)}`;
  if (national.length > 5) out += ` ${national.slice(5, 7)}`;
  if (national.length > 7) out += ` ${national.slice(7, 9)}`;
  return out;
}
