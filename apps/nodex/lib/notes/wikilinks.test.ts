import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { type KnownNotes, remarkTags, remarkWikiLinks } from "./wikilinks";

const known: KnownNotes = new Map([
  ["teclado", { id: "id-teclado", folder: "Equipos" }],
  ["perfil", { id: "id-perfil", folder: "" }],
]);

const render = (body: string) =>
  renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm, [remarkWikiLinks, { known }]] }, body));

test("a link to an existing note leads to it and carries its folder", () => {
  assert.match(render("ver [[Teclado]] ya"), /<a href="\/notas\/id-teclado" data-folder="Equipos">Teclado<\/a>/);
});

test("the title is matched ignoring case", () => {
  assert.match(render("[[TECLADO]]"), /href="\/notas\/id-teclado"/);
});

test("the text after | is what is shown, and #Sección is kept in the label", () => {
  assert.match(render("[[Teclado|mi teclado]]"), />mi teclado<\/a>/);
  assert.match(render("[[Teclado#Switches]]"), />Teclado › Switches<\/a>/);
});

test("a pending link is marked and leads to creating the note", () => {
  const html = render("[[Nada aún]]");
  assert.match(html, /data-pending="true"/);
  assert.match(html, /href="\/notas\/nueva\?titulo=Nada%20a%C3%BAn"/);
});

test("a link in code stays as written, and a link inside a link is not nested", () => {
  assert.match(render("`[[Teclado]]`"), /<code>\[\[Teclado\]\]<\/code>/);
  assert.doesNotMatch(render("```\n[[Teclado]]\n```"), /<a /);
});

test("a link works inside a list item, a heading and a table cell", () => {
  assert.match(render("- [[Perfil]]"), /<li><a href="\/notas\/id-perfil"/);
  assert.match(render("# [[Perfil]]"), /<h1><a /);
  assert.match(render("| a |\n|---|\n| [[Perfil]] |"), /<td><a /);
});

test("raw HTML is shown as text, never run (RNC-08)", () => {
  const html = render('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">');
  assert.doesNotMatch(html, /<script|<img/);
  assert.match(html, /&lt;script&gt;/);
});

test("a #tag in running text is a link to the notes that carry it, and code and `#fff` stay text", () => {
  const html = renderToStaticMarkup(createElement(Markdown, { remarkPlugins: [remarkGfm, [remarkWikiLinks, { known }], remarkTags] }, "#Equipos y #uso/diario, color `#fff`, PR #1044, a#b"));
  assert.match(html, /<a href="\/notas\?tag=equipos" data-tag="true">#Equipos<\/a>/);
  assert.match(html, /href="\/notas\?tag=uso%2Fdiario"/);
  assert.doesNotMatch(html, /tag=fff|tag=1044|tag=b/);
});
