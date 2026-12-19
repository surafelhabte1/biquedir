import type { Translate } from "./translate";

const PHONE_IN_USE = /^This phone number is already used by (.+)\. Check that person's record or use a different number\.$/;

const NAMED: Array<[RegExp, string]> = [
  [/^This phone number belongs to (.+)\. Enter the successor's own phone number\.$/, "This phone number belongs to {name}. Enter the successor's own phone number."],
  [/^This phone number is kept as a sign-in number of (.+)\. Use a different number\.$/, "This phone number is kept as a sign-in number of {name}. Use a different number."],
];

/** Translates an API error message, including ones that carry a person's name. */
export function apiMessage(t: Translate, message: string) {
  const phoneInUse = PHONE_IN_USE.exec(message);
  if (phoneInUse) return t("This phone number is already used by {name}. Check that person's record or use a different number.", { name: phoneInUse[1]! });
  for (const [pattern, text] of NAMED) {
    const match = pattern.exec(message);
    if (match) return t(text, { name: match[1]! });
  }
  return t(message);
}
