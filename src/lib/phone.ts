import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Returns a Sri Lankan mobile number in E.164 (+947XXXXXXXX), or null. */
export function toLkMobile(input: string): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), "LK");
  if (!parsed?.isValid() || parsed.country !== "LK") return null;
  return /^\+947\d{8}$/.test(parsed.number) ? parsed.number : null;
}
