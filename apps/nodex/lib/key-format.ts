import { randomBytes } from "node:crypto";

import { z } from "zod";

export const CODE_PREFIX = "ndc_";
export const KEY_PREFIX = "ndk_";

// 32 random bytes need no pepper: the digest of a 256-bit value cannot be walked back.
export function newSecret(prefix: typeof CODE_PREFIX | typeof KEY_PREFIX): string {
  return prefix + randomBytes(32).toString("base64url");
}

export function isKey(value: string): boolean {
  // `cbk_` is the prefix minted before the rename; those keys keep working until revoked.
  return /^(ndk|cbk)_[A-Za-z0-9_-]{43}$/.test(value);
}

// The bearer of `Authorization: Bearer ndk_…`, or null for any other header.
export function bearerOf(header: string | null): string | null {
  const bearer = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
  return bearer !== null && isKey(bearer) ? bearer : null;
}

// `keys.name` holds 1 to 80 characters; the form and the action check the same schema.
export const keyNameSchema = z.string().trim().min(1).max(80);

// RC-17: the command that connects Claude Code with a key the person minted by hand.
export function claudeCodeCommand(site: string, key: string): string {
  return `claude mcp add --transport http nodex ${site}/mcp --header "Authorization: Bearer ${key}"`;
}
