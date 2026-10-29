export interface AuthenticatedSession {
  session: { id: string; userId: string; expiresAt: string };
  user: { id: string; email: string };
}

// Called exclusively by server pages. The API validates the cookie; this app
// never interprets a cookie as proof of authentication.
export async function readSession(cookie: string): Promise<AuthenticatedSession | null> {
  const origin = process.env.BIQUEDIR_API_ORIGIN ?? "http://localhost:3000";
  const response = await fetch(`${origin}/api/auth/get-session`, {
    headers: { cookie },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Authentication service unavailable.");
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
