/**
 * The name shown as "Performed by" in audit logs: the person's profile name.
 * Older entries saved the sign-in name, which can be a placeholder such as
 * "Member" or a phone number, so those values are skipped.
 */
type AuditActor = {
  givenName?: string | null;
  fatherName?: string | null;
  grandfatherName?: string | null;
  authUser?: { name?: string | null } | null;
} | null | undefined;

const PLACEHOLDER_NAMES = new Set(["member", "administrator"]);

function realName(value: unknown) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name || PLACEHOLDER_NAMES.has(name.toLowerCase())) return null;
  if (!/\p{L}/u.test(name) || /^[+\d]/.test(name)) return null;
  return name;
}

export function auditActorName(snapshot: unknown, actor: AuditActor, fallback: string) {
  return realName([actor?.givenName, actor?.fatherName, actor?.grandfatherName].filter(Boolean).join(" "))
    ?? realName(snapshot)
    ?? realName(actor?.authUser?.name)
    ?? fallback;
}
