// RC-26: what a save refuses, answered as a line and a kind, never the value. The database's `card_line` refuses the
// card shape again as the last line; the other three kinds live here alone.
export type SecretKind = "label" | "card" | "token" | "account";
export type SecretHit = { line: number; kind: SecretKind };

// Accents folded away, so «contraseña» and «contrasena» are one word.
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// The words that name a secret.
const WORDS = "contrasena|clave|password|passcode|passphrase|pin|cvv|token|api[ _-]?key|secret|secreto";

// A word that names a secret, then `:` or `=` and something on the same line. The word alone never matches.
const LABEL = new RegExp(`(?<![\\p{L}\\p{N}])(?:${WORDS})[\\s*_"']*[:=]\\s*[^\\s*_"']`, "u");

// The same with up to four words between («clave del wifi: hunter22»). A sentence after the colon is prose, so the value
// must be one word of four characters or more that closes the line.
const NAMED = new RegExp(`(?<![\\p{L}\\p{N}])(?:${WORDS})(?:\\s+[\\p{L}\\p{N}_-]+){1,4}[\\s*_"']*[:=]\\s*[^\\s*_"']{4,}[*_"'.,;]*\\s*$`, "u");

const TOKENS = [/(?<![\p{L}\p{N}])sk-[\w-]{16,}/u, /(?<![\p{L}\p{N}])gh[pousr]_\w{20,}/u, /eyJ[\w-]+\.[\w-]+\.[\w-]+/u, /-----BEGIN [A-Z ]*KEY-----/u];

// 9 to 20 digits within a few characters of the word, on either side.
const ACCOUNT_WORD = "(?:cuenta|ahorros|corriente)";
const DIGITS = "(\\d(?:[ -]?\\d){8,19})";
const ACCOUNT = [new RegExp(`${ACCOUNT_WORD}\\D{0,25}?${DIGITS}`, "u"), new RegExp(`${DIGITS}\\D{0,25}?${ACCOUNT_WORD}`, "u")];

export function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    const digit = Number(digits[digits.length - 1 - index]);
    sum += index % 2 === 1 ? Math.floor((digit * 2) / 10) + ((digit * 2) % 10) : digit;
  }
  return sum % 10 === 0;
}

// The same rule as `nodex.card_line`: a span of whole digit groups (split on single spaces or dashes) of 13 to 19
// digits that passes Luhn. A bare 20-digit run is tested only as itself, so a long serial is never refused.
function hasCard(line: string): boolean {
  for (const [run] of line.matchAll(/\d+(?:[ -]\d+)*/g)) {
    const groups = run.split(/[ -]/);
    for (let from = 0; from < groups.length; from++) {
      let digits = "";
      for (let to = from; to < groups.length; to++) {
        digits += groups[to];
        if (digits.length > 19) break;
        if (digits.length >= 13 && luhnValid(digits)) return true;
      }
    }
  }
  return false;
}

function hasAccount(line: string): boolean {
  return ACCOUNT.some((pattern) => {
    const digits = pattern.exec(line)?.[1];
    return digits !== undefined && digits.replace(/\D/g, "").length <= 20;
  });
}

function kindOf(line: string): SecretKind | null {
  const folded = fold(line);
  if (LABEL.test(folded) || NAMED.test(folded)) return "label";
  if (hasCard(line)) return "card";
  if (TOKENS.some((pattern) => pattern.test(line))) return "token";
  if (hasAccount(folded)) return "account";
  return null;
}

/** The first line of `text` that pairs a secret with its value, or null. */
export function findSecret(text: string): SecretHit | null {
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const kind = kindOf(lines[index]);
    if (kind) return { line: index + 1, kind };
  }
  return null;
}
