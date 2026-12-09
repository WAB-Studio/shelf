// RC-45: the vault's cryptography, run in the person's browser with WebCrypto and nowhere else. The passphrase and the key
// it derives never leave the page: this module has no network, no storage and no logging.

export const KDF = "pbkdf2-sha256";
export const ITERATIONS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERIFIER_PLAIN = "nodex-vault-v1";
const VERIFIER_AAD = "vault";

export type VaultRecord = { kdf: string; iterations: number; salt: string; verifier: string; verifierIv: string };
export type BrowserSealed = { ciphertext: string; iv: string; authTag: string };

const subtle = () => globalThis.crypto.subtle;
const encoder = new TextEncoder();

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

// The key is not extractable: the page can use it and cannot read it back.
export async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await subtle().importKey("raw", encoder.encode(passphrase.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

// `context` binds a value to its note and label, as the server's own seal does.
export async function sealValue(key: CryptoKey, plain: string, context: string): Promise<BrowserSealed> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const out = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(context) }, key, encoder.encode(plain)));
  return { ciphertext: toBase64(out.slice(0, out.length - TAG_BYTES)), iv: toBase64(iv), authTag: toBase64(out.slice(out.length - TAG_BYTES)) };
}

// Throws when the key, the tag or the context is wrong.
export async function openValue(key: CryptoKey, sealed: BrowserSealed, context: string): Promise<string> {
  const body = fromBase64(sealed.ciphertext);
  const tag = fromBase64(sealed.authTag);
  const joined = new Uint8Array(body.length + tag.length);
  joined.set(body);
  joined.set(tag, body.length);
  const plain = await subtle().decrypt({ name: "AES-GCM", iv: fromBase64(sealed.iv), additionalData: encoder.encode(context) }, key, joined);
  return new TextDecoder().decode(plain);
}

/** A new vault: the key to keep in memory and the record to store. */
export async function createVault(passphrase: string): Promise<{ key: CryptoKey; record: VaultRecord }> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const sealed = await sealValue(key, VERIFIER_PLAIN, VERIFIER_AAD);
  return { key, record: { kdf: KDF, iterations: ITERATIONS, salt: toBase64(salt), verifier: `${sealed.ciphertext}.${sealed.authTag}`, verifierIv: sealed.iv } };
}

/** The key a passphrase opens, or null when it is not the one the vault was made with. */
export async function unlockVault(passphrase: string, record: VaultRecord): Promise<CryptoKey | null> {
  const key = await deriveKey(passphrase, fromBase64(record.salt), record.iterations);
  const [ciphertext, authTag] = record.verifier.split(".");
  try {
    return (await openValue(key, { ciphertext, authTag, iv: record.verifierIv }, VERIFIER_AAD)) === VERIFIER_PLAIN ? key : null;
  } catch {
    return null;
  }
}
