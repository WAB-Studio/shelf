export type SessionUser = { id: string; email: string };

// The person a verified claims set names, or null when it names no one this app serves.
export function userOf(claims: Record<string, unknown>): SessionUser | null {
  // An anonymous sign-in also carries the `authenticated` role.
  if (claims.is_anonymous) return null;

  const { sub, email } = claims;
  if (typeof sub !== "string" || typeof email !== "string") return null;

  return { id: sub, email };
}
