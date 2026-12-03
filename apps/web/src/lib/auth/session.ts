import { getApiOrigin } from "../api-origin.ts";

export interface AuthenticatedSession {
  session: { id: string; userId: string; expiresAt: string };
  user: { id: string; email: string };
}
// Called exclusively by server pages. The API validates the cookie; this app
// never interprets a cookie as proof of authentication.
export async function readSession(cookie: string): Promise<AuthenticatedSession | null> {
  // The API may briefly be unreachable (e.g. still starting up in dev); retry once before failing,
  // and turn a raw connection error into a clean message instead of a 500 stack trace.
  let response: Response | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      response = await fetch(`${getApiOrigin()}/api/auth/get-session`, {
        headers: { cookie },
        cache: "no-store",
      });
      break;
    } catch (error) {
      if (attempt >= 1) throw new Error("Authentication service unavailable.");
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  if (!response || !response.ok) throw new Error("Authentication service unavailable.");
  const value: unknown = await response.json();
  if (value === null) return null;
  if (typeof value !== "object" || !value || !("session" in value) || !("user" in value)) {
    throw new Error("Invalid authentication response.");
  }
  const { session, user } = value as AuthenticatedSession;
  if (!session?.id || !user?.id || session.userId !== user.id || typeof user.email !== "string" || !Number.isFinite(Date.parse(session.expiresAt)) || Date.parse(session.expiresAt) <= Date.now()) {
    throw new Error("Invalid authentication response.");
  }
  return { session, user };
}
