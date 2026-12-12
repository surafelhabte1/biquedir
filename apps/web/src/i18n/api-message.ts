import type { Translate } from "./translate";

const PHONE_IN_USE = /^This phone number is already used by (.+)\. Check that person's record or use a different number\.$/;

/** Translates an API error message, including ones that carry a person's name. */
export function apiMessage(t: Translate, message: string) {
  const phoneInUse = PHONE_IN_USE.exec(message);
  if (phoneInUse) return t("This phone number is already used by {name}. Check that person's record or use a different number.", { name: phoneInUse[1]! });
  return t(message);
}
