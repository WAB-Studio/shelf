// Unsaved input kept in this tab's sessionStorage, so a reload (the desktop app reloads its views) gives it back.
// Session, not local: a note's text or an address never lands on disk nor outlives the tab.

const PREFIX = "nodex.draft.";

export function readDraft(key: string): string | null {
  try {
    return sessionStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writeDraft(key: string, value: string): void {
  try {
    sessionStorage.setItem(PREFIX + key, value);
  } catch {
    // Storage refused: the text holds until the page goes.
  }
}

export function clearDraft(key: string): void {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing kept to drop.
  }
}

// For `useSyncExternalStore`: only this tab's own typing changes a draft, and that re-renders on its own.
export function subscribeNothing(): () => void {
  return () => {};
}

// A note's draft names the version it was typed over; over any other version it is stale and reads as none.
export function noteDraft(version: number, body: string): string {
  return JSON.stringify({ version, body });
}

export function noteDraftBody(stored: string | null, version: number): string | null {
  if (stored === null) return null;
  try {
    const draft = JSON.parse(stored) as { version?: unknown; body?: unknown };
    return draft.version === version && typeof draft.body === "string" ? draft.body : null;
  } catch {
    return null;
  }
}

// RC-27: the address a code went to, so a reload while the person reads their mail stays on the code step.
const SIGN_IN = "sign-in";
const SIGN_IN_HOLD_MS = 60 * 60_000;

export function keepSignIn(email: string): void {
  writeDraft(SIGN_IN, JSON.stringify({ email, sentAt: Date.now() }));
}

export function dropSignIn(): void {
  clearDraft(SIGN_IN);
}

// The address, or null when nothing was sent or the send is older than a code lives.
export function pendingSignIn(): string | null {
  const stored = readDraft(SIGN_IN);
  if (stored === null) return null;
  try {
    const { email, sentAt } = JSON.parse(stored) as { email?: unknown; sentAt?: unknown };
    if (typeof email === "string" && typeof sentAt === "number" && Date.now() - sentAt < SIGN_IN_HOLD_MS) return email;
  } catch {
    // Unreadable: as good as nothing pending.
  }
  dropSignIn();
  return null;
}
