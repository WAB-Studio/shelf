import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const KEY_VERSION = 1;

export type Sealed = { ciphertext: string; iv: string; authTag: string; keyVersion: number };

// A message names the cause, never a value: an error here reaches logs.
export class SecretsKeyError extends Error {
  constructor(reason: "missing" | "shape") {
    super(reason === "missing" ? "NODEX_SECRETS_KEY is not set: secrets cannot be saved or read." : "NODEX_SECRETS_KEY must be the base64 of exactly 32 bytes.");
    this.name = "SecretsKeyError";
  }
}

// RC-40: the key is the base64 of 32 bytes; anything else fails closed.
export function loadKey(raw: string | undefined): Buffer {
  if (!raw) throw new SecretsKeyError("missing");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new SecretsKeyError("shape");
  return key;
}

// `context` binds a value to the row it lives in, so a ciphertext copied to another note or label no longer opens.
export function seal(plain: string, key: Buffer, context: string): Sealed {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64"), keyVersion: KEY_VERSION };
}

export function open(sealed: Pick<Sealed, "ciphertext" | "iv" | "authTag">, key: Buffer, context: string): string {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(sealed.iv, "base64"));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(sealed.authTag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(sealed.ciphertext, "base64")), decipher.final()]).toString("utf8");
}
