"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";

import { saveExisting, type Current } from "@/app/actions/notes";
import { Bar, Button, Compare, MonoField, Panel, Row, Segmented, Stack, Text, Unsaved, Version } from "@/components/ui";
import { clearDraft, noteDraft, noteDraftBody, readDraft, subscribeNothing, writeDraft } from "@/lib/drafts";
import { agoUnit } from "@/lib/notes/ago";
import { failureOf, saveSchema, type NoteFailure } from "@/lib/notes/schema";
import { MarkdownBody, type KnownEntries } from "./markdown-body";
import { useProblems } from "./problems";

type Props = {
  note: { id: string; title: string; folder: string; body: string; version: number };
  known: KnownEntries;
  startEditing: boolean;
  chip: ReactNode;
  menu: ReactNode;
  intro: ReactNode;
  // The body as the server rendered it, shown until «Editar».
  children: ReactNode;
};

// Where a line starts and ends in the text, to put the caret on the line a refusal names (RC-26).
function lineRange(text: string, line: number): [number, number] {
  const lines = text.split("\n");
  const start = lines.slice(0, line - 1).reduce((sum, each) => sum + each.length + 1, 0);
  return [start, start + (lines[line - 1]?.length ?? 0)];
}

// RC-59, RC-09: the body as a mono field with a preview, saved under the version it was edited from.
export function NoteEditor({ note, known, startEditing, chip, menu, intro, children }: Props) {
  const t = useTranslations("note");
  const format = useFormatter();
  const router = useRouter();
  const problems = useProblems();
  const field = useRef<HTMLTextAreaElement>(null);
  const [editing, setEditing] = useState(startEditing);
  const [preview, setPreview] = useState(false);
  // A reload while editing reopens the editor (`?editar=1`) on the text typed so far, unless the note moved on since.
  const draftKey = `note.${note.id}`;
  const stored = useSyncExternalStore(subscribeNothing, () => readDraft(draftKey), () => null);
  const restored = useMemo(() => noteDraftBody(stored, note.version), [stored, note.version]);
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? restored ?? note.body;
  const [problem, setProblem] = useState<{ message: string; secret: boolean } | null>(null);
  const [conflict, setConflict] = useState<Current | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = editing && text !== note.body;

  function setText(value: string) {
    setTyped(value);
    writeDraft(draftKey, noteDraft(note.version, value));
  }

  function dropText() {
    setTyped(null);
    clearDraft(draftKey);
  }

  function refuse(message: string, failure?: NoteFailure) {
    const secret = failure?.kind !== undefined && failure.field === "body";
    setProblem({ message, secret });
    if (failure?.kind !== undefined && secret) {
      setPreview(false);
      const [start, end] = lineRange(text, failure.line);
      requestAnimationFrame(() => {
        field.current?.focus();
        field.current?.setSelectionRange(start, end);
      });
    }
  }

  // After a conflict the title and folder are the current ones: this edit changed the text alone, never where the note lives.
  function save(over: { version: number; title: string; folder: string } = { version: note.version, title: note.title, folder: note.folder }) {
    // Nothing to save until the text differs; the conflict's «Quedarme con la mía» names its own version.
    if (pending || (!dirty && over.version === note.version)) return;
    const input = { id: note.id, baseVersion: over.version, title: over.title, folder: over.folder, body: text };
    const parsed = saveSchema.safeParse(input);
    if (!parsed.success) {
      const failure = failureOf(parsed.error);
      refuse(problems.failure(failure), failure);
      return;
    }
    startTransition(async () => {
      try {
        const result = await saveExisting(input);
        if (result.ok) {
          clearDraft(draftKey);
          setProblem(null);
          setConflict(null);
          setEditing(false);
          router.replace(`/notas/${note.id}`);
          router.refresh();
        } else if (result.reason === "conflict") {
          setProblem(null);
          setConflict(result.current);
        } else {
          refuse(problems.refusal(result), "failure" in result ? result.failure : undefined);
        }
      } catch {
        refuse(problems.refusal({ ok: false, reason: "failed", otherId: null, detail: null }));
      }
    });
  }

  function cancel() {
    if (dirty && !window.confirm(t("leave"))) return;
    dropText();
    setProblem(null);
    setConflict(null);
    setEditing(false);
    router.replace(`/notas/${note.id}`);
  }

  // The latest save and the leave guard, read by listeners that are registered once.
  const latest = useRef({ save, dirty });
  useEffect(() => {
    latest.current = { save, dirty };
  });
  useEffect(() => {
    if (!editing) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        latest.current.save();
      }
    };
    // Closing the tab and following any link inside the app both ask first.
    const onUnload = (event: BeforeUnloadEvent) => {
      if (latest.current.dirty) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest("a[href]");
      if (!link || !latest.current.dirty || link.getAttribute("target") === "_blank") return;
      if (!window.confirm(t("leave"))) {
        event.preventDefault();
        event.stopPropagation();
      } else {
        clearDraft(draftKey);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [editing, t, draftKey]);

  // «Usar la de ahora»: drops this edit and reads what is saved.
  function takeTheirs() {
    clearDraft(draftKey);
    setConflict(null);
    setEditing(false);
    router.replace(`/notas/${note.id}`);
    router.refresh();
  }

  // The address says «editing» too, so a reload comes back to the editor rather than to the read view.
  function startEdit() {
    setEditing(true);
    window.history.replaceState(null, "", `/notas/${note.id}?editar=1`);
  }

  if (!editing) {
    return (
      <>
        <Bar start={chip}>
          <Button onClick={startEdit}>{t("edit")}</Button>
          {menu}
        </Bar>
        {intro}
        {children}
      </>
    );
  }

  const now = new Date();
  return (
    <>
      <Bar start={chip}>
        {dirty ? <Unsaved>{t("unsaved")}</Unsaved> : null}
        {problem ? <Text error>{problem.message}</Text> : null}
        <Button disabled={pending || !dirty} onClick={() => save()}>{t(pending ? "saving" : "save")}</Button>
        <Button variant="soft" disabled={pending} onClick={cancel}>{t("cancel")}</Button>
      </Bar>
      {intro}
      {conflict ? (
        <Panel>
          <Text>{t("conflict", { from: t(conflict.savedFrom === "claude" ? "fromClaude" : "fromWeb"), when: format.relativeTime(new Date(conflict.savedAt), { now, unit: agoUnit(new Date(conflict.savedAt), now) }) })}</Text>
          {conflict.folder !== note.folder ? <Text>{t("folderDiffers", { folder: conflict.folder || t("root"), mine: note.folder || t("root") })}</Text> : null}
          <Compare>
            <Version caption={t("mine")}>{text}</Version>
            <Version caption={t("theirs")}>{conflict.body}</Version>
          </Compare>
          <Row>
            <Button loading={pending} onClick={() => save({ version: conflict.version, title: conflict.title, folder: conflict.folder })}>{t("keepMine")}</Button>
            <Button variant="soft" onClick={takeTheirs}>{t("useTheirs")}</Button>
            <Button
              variant="soft"
              onClick={() => {
                void navigator.clipboard?.writeText(text).catch(() => undefined);
                takeTheirs();
              }}
            >
              {t("copyMine")}
            </Button>
          </Row>
        </Panel>
      ) : null}
      <Stack>
        <Segmented
          label={t("view")}
          value={preview ? "preview" : "text"}
          options={[
            { value: "text", label: t("text") },
            { value: "preview", label: t("preview") },
          ]}
          onChange={(next) => setPreview(next === "preview")}
        />
        {preview ? <MarkdownBody body={text} known={known} /> : <MonoField ref={field} label={t("body")} value={text} onChange={(event) => setText(event.target.value)} />}
        {problem?.secret ? <Text error>{problem.message}</Text> : null}
      </Stack>
    </>
  );
}
