"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { deleteNoteSecret, revealNoteSecret, saveNoteSecret, type SecretOutcome } from "@/app/actions/secrets";
import { Button, Field, Form, ListRow, Modal, Row, Text } from "@/components/ui";

type Props = { noteId: string; labels: string[] };
type Ask = { kind: "delete" | "overwrite"; label: string } | null;

const MASK = "••••••";

const without = (name: string) => (now: Record<string, string>) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== name));

// RC-40: the secrets kept beside a note. A value reaches the screen only on «Mostrar» or «Copiar», and is dropped from it
// when hidden again or when the note changes.
export function SecretsPanel({ noteId, labels }: Props) {
  const t = useTranslations("secrets");
  const router = useRouter();
  const [shown, setShown] = useState<Record<string, string>>({});
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [ask, setAsk] = useState<Ask>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const say = (problem: string) => t(`problems.${problem}` as Parameters<typeof t>[0]);

  // Runs an action; a refusal lands beside the secrets, a success goes to `onDone`.
  function run<T>(action: () => Promise<SecretOutcome<T>>, onDone: (value: T) => void | Promise<void>) {
    if (pending) return;
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) {
          setMessage(null);
          await onDone(result.value);
        } else {
          setAsk(null);
          setMessage(say(result.problem));
        }
      } catch {
        setAsk(null);
        setMessage(say("failed"));
      }
    });
  }

  function toggle(name: string) {
    if (name in shown) {
      setShown(without(name));
      return;
    }
    run(() => revealNoteSecret({ noteId, label: name }), (plain) => setShown((now) => ({ ...now, [name]: plain })));
  }

  function copy(name: string) {
    run(() => revealNoteSecret({ noteId, label: name }), async (plain) => {
      try {
        await navigator.clipboard.writeText(plain);
        setCopied(name);
        setTimeout(() => setCopied(null), 2000);
      } catch {
        setMessage(t("copyFailed"));
      }
    });
  }

  function save() {
    run(() => saveNoteSecret({ noteId, label, value }), () => {
      setAsk(null);
      setLabel("");
      setValue("");
      setShown({});
      router.refresh();
    });
  }

  function remove(name: string) {
    run(() => deleteNoteSecret({ noteId, label: name }), () => {
      setAsk(null);
      setShown(without(name));
      router.refresh();
    });
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The schema trims the label, so the stored one is compared trimmed.
    const typed = label.normalize("NFC").trim();
    if (labels.includes(typed)) setAsk({ kind: "overwrite", label: typed });
    else save();
  }

  return (
    <>
      {labels.length === 0 ? <Text>{t("none")}</Text> : null}
      {labels.map((name) => (
        <ListRow
          key={name}
          title={name}
          meta={name in shown ? shown[name] : MASK}
          action={
            <Row>
              <Button type="button" size="1" variant="soft" disabled={pending} onClick={() => toggle(name)}>
                {name in shown ? t("hide") : t("show")}
              </Button>
              <Button type="button" size="1" variant="soft" disabled={pending} onClick={() => copy(name)}>
                {copied === name ? t("copied") : t("copy")}
              </Button>
              <Button type="button" size="1" variant="soft" color="red" disabled={pending} onClick={() => setAsk({ kind: "delete", label: name })}>
                {t("delete")}
              </Button>
            </Row>
          }
        />
      ))}
      <Form onSubmit={submit}>
        <Field label={t("label")} value={label} maxLength={80} autoComplete="off" onChange={(event) => setLabel(event.target.value)} />
        <Field label={t("value")} type="password" value={value} autoComplete="new-password" onChange={(event) => setValue(event.target.value)} />
        {message ? <Text error>{message}</Text> : null}
        <Row>
          <Button type="submit" disabled={pending || label.trim() === "" || value === ""}>
            {pending ? t("saving") : t("save")}
          </Button>
        </Row>
      </Form>
      <Modal
        open={ask !== null}
        onClose={() => setAsk(null)}
        title={ask?.kind === "delete" ? t("deleteTitle", { label: ask.label }) : t("overwriteTitle", { label: ask?.label ?? "" })}
        description={ask?.kind === "delete" ? t("deleteText") : t("overwriteText")}
      >
        <Row>
          <Button
            type="button"
            color={ask?.kind === "delete" ? "red" : undefined}
            disabled={pending}
            onClick={() => (ask?.kind === "delete" ? remove(ask.label) : save())}
          >
            {ask?.kind === "delete" ? t("delete") : t("overwrite")}
          </Button>
          <Button type="button" variant="soft" onClick={() => setAsk(null)}>
            {t("cancel")}
          </Button>
        </Row>
      </Modal>
    </>
  );
}
