import assert from "node:assert/strict";
import { test } from "node:test";

import { findSecret, luhnValid } from "./privacy";

const kind = (text: string) => findSecret(text)?.kind ?? null;

test("a label with a value is refused, in either spelling and either separator", () => {
  assert.equal(kind("PIN: 1234"), "label");
  assert.equal(kind("contraseña = hunter2"), "label");
  assert.equal(kind("Contrasena: abc"), "label");
  assert.equal(kind("api key: xyz"), "label");
  assert.equal(kind("- **clave**: abc123"), "label");
  assert.equal(kind("cvv=123"), "label");
});

test("a label with nothing after it passes", () => {
  assert.equal(kind("contraseña:"), null);
  assert.equal(kind("token = "), null);
});

test("the words alone pass", () => {
  assert.equal(kind("nunca guardes contraseñas"), null);
  assert.equal(kind("el PIN del teclado se cambia en VIA"), null);
  assert.equal(kind("Pinterest: ideas"), null);
});

test("a card number that passes Luhn is refused, plain, spaced or dashed", () => {
  assert.equal(kind("4111111111111111"), "card");
  assert.equal(kind("tarjeta 4111 1111 1111 1111 vence"), "card");
  assert.equal(kind("4111-1111-1111-1111"), "card");
  assert.equal(kind("hola 12 4111 1111 1111 1111"), "card");
});

test("digits that fail Luhn, or run past 19, pass", () => {
  assert.equal(kind("4111111111111112"), null);
  assert.equal(kind("12345678901234567890"), null);
  assert.equal(kind("pedido 123456"), null);
});

test("Luhn", () => {
  assert.equal(luhnValid("79927398713"), true);
  assert.equal(luhnValid("79927398710"), false);
});

test("a key-shaped token is refused", () => {
  assert.equal(kind("sk-abcdefghijklmnopqrstu"), "token");
  assert.equal(kind("ghp_abcdefghijklmnopqrstuvwxyz0123"), "token");
  assert.equal(kind("eyJhbGciOi.eyJzdWIiOiIx.c2lnbmF0dXJl"), "token");
  assert.equal(kind("-----BEGIN PRIVATE KEY-----"), "token");
  assert.equal(kind("sk-corto"), null);
});

test("account digits next to cuenta, ahorros or corriente are refused", () => {
  assert.equal(kind("cuenta de ahorros 123456789"), "account");
  assert.equal(kind("1234567890 es mi cuenta"), "account");
  assert.equal(kind("Corriente: 123-456-789-0"), "account");
  assert.equal(kind("la cuenta 12345"), null);
  assert.equal(kind("mi cuenta de ahorros sube"), null);
});

test("it answers the line number and the kind, never the value", () => {
  const hit = findSecret("uno\ndos\nPIN: 987654\ncuatro");
  assert.deepEqual(hit, { line: 3, kind: "label" });
  assert.equal(JSON.stringify(hit).includes("987654"), false);
});

test("the first offending line wins, and a clean text has none", () => {
  assert.equal(findSecret("a\r\nclave: x\r\n4111111111111111")?.line, 2);
  assert.equal(findSecret("una nota limpia\ncon dos líneas"), null);
});

test("a label with a few words before its colon is refused when one word follows", () => {
  assert.equal(kind("clave del wifi: hunter22"), "label");
  assert.equal(kind("- **Contraseña del router de casa**: casaverde"), "label");
  assert.equal(kind("Mi API key de Stripe = abcd1234"), "label");
  assert.equal(kind("el pin de la tarjeta: 4821"), "label");
});

test("prose that mentions the words with a colon passes", () => {
  assert.equal(kind("la clave del éxito: constancia y disciplina"), null);
  assert.equal(kind("El token se renueva cada hora y se guarda en la caja: revisar"), null);
  assert.equal(kind("clave del wifi: está en la nota de la casa"), null);
  assert.equal(kind("pin del mapa: ok"), null);
  assert.equal(kind("Una clave muy larga que no termina nunca en nada: valor"), null);
});
