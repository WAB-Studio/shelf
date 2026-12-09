"use client";

import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { createNoteVault, deleteNoteSecret, readNoteBrowserSecret, revealNoteSecret, saveNoteBrowserSecret, saveNoteSecret, type SecretOutcome } from "@/app/actions/secrets";
import { Button, Field, Form, ListRow, Menu, Modal, Row, Text } from "@/components/ui";
import { valueSchema } from "@/lib/secrets/schema";
import { createVault, openValue, sealValue, unlockVault, type VaultRecord } from "@/lib/vault/crypto";
import { currentKey, isUnlocked, lock, subscribe, unlockWith } from "@/lib/vault/keyring";
import { newPassphraseSchema } from "@/lib/vault/schema";

type Item = { label: string; onlyMe: boolean };
type Props = { noteId: string; secrets: Item[]; vault: VaultRecord | null };
type Ask = { kind: "delete" | "overwrite"; label: string } | null;
// What waits for the vault to open: the press that asked for it.
type Gate = { then: (key: CryptoKey) => void } | null;
type Kind = "server" | "browser";

const MASK = "••••••";

const without = (name: string) => (now: Record<string, string>) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== name));

// A problem raised inside an action chain; its message is a key of `secrets.problems`.
class Problem extends Error {}

// RC-40, RC-45: the secrets kept beside a note. A server-sealed value reaches the screen only on «Mostrar» or «Copiar»;
// a «solo yo» one is opened here, by the vault's key, which lives in this page's memory and locks after ten idle minutes.
export function SecretsPanel({ noteId, secrets, vault }: Props) {
  const t = useTranslations("secrets");
  const router = useRouter();
  const unlocked = useSyncExternalStore(subscribe, isUnlocked, () => false);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [kind, setKind] = useState<Kind>("server");
  const [adding, setAdding] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const [gate, setGate] = useState<Gate>(null);
  const [passphrase, setPassphrase] = useState("");
  const [again, setAgain] = useState("");
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const say = (problem: string) => t(`problems.${problem}` as Parameters<typeof t>[0]);
  const onlyMeLabels = secrets.filter((secret) => secret.onlyMe).map((secret) => secret.label);

  // Locking drops every «solo yo» value from the screen with the key.
  const onlyMeKey = onlyMeLabels.join("\n");
  useEffect(
    () =>
      subscribe(() => {
        if (!isUnlocked()) setShown((now) => Object.fromEntries(Object.entries(now).filter(([name]) => !onlyMeKey.split("\n").includes(name))));
      }),
    [onlyMeKey],
  );

  // Runs an action; a refusal lands beside the secrets, a success goes to `onDone`. `onDone` may raise a `Problem`.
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
      } catch (error) {
        setAsk(null);
        setMessage(say(error instanceof Problem ? error.message : "failed"));
      }
    });
  }

  // The vault's key, asking the person for the passphrase first when it is locked.
  function withKey(then: (key: CryptoKey) => void) {
    const key = currentKey();
    if (key) then(key);
    else {
      setGateMessage(null);
      setGate({ then });
    }
  }

  function closeGate() {
    setGate(null);
    setPassphrase("");
    setAgain("");
    setGateMessage(null);
  }

  function submitGate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !gate) return;
    const waiting = gate;
    startTransition(async () => {
      try {
        if (vault === null) {
          const checked = newPassphraseSchema.safeParse({ passphrase, again });
          if (!checked.success) {
            setGateMessage(say(checked.error.issues[0].message));
            return;
          }
          const made = await createVault(passphrase);
          const stored = await createNoteVault(made.record);
          if (!stored.ok) {
            setGateMessage(say(stored.problem));
            return;
          }
          unlockWith(made.key);
          closeGate();
          router.refresh();
          waiting.then(made.key);
          return;
        }
        const key = await unlockVault(passphrase, vault);
        if (!key) {
          setGateMessage(say("wrongPassphrase"));
          return;
        }
        unlockWith(key);
        closeGate();
        waiting.then(key);
      } catch {
        setGateMessage(say("failed"));
      }
    });
  }

  // A server-sealed secret opens on the server (and is logged); a «solo yo» one is fetched sealed and opened here.
  function reveal(name: string, onPlain: (plain: string) => void | Promise<void>) {
    if (!onlyMeLabels.includes(name)) {
      run(() => revealNoteSecret({ noteId, label: name }), onPlain);
      return;
    }
    withKey((key) =>
      run(() => readNoteBrowserSecret({ noteId, label: name }), async (sealed) => {
        let plain: string;
        try {
          plain = await openValue(key, sealed, `${noteId}:${name}`);
        } catch {
          throw new Problem("openFailed");
        }
        await onPlain(plain);
      }),
    );
  }

  function toggle(name: string) {
    if (name in shown) {
      setShown(without(name));
      return;
    }
    reveal(name, (plain) => setShown((now) => ({ ...now, [name]: plain })));
  }

  function copy(name: string) {
    reveal(name, async (plain) => {
      try {
        await navigator.clipboard.writeText(plain);
        setCopied(name);
        setTimeout(() => setCopied(null), 2000);
      } catch {
        setMessage(t("copyFailed"));
      }
    });
  }

  function done() {
    setAsk(null);
    setAdding(false);
    setLabel("");
    setValue("");
    setShown({});
    router.refresh();
  }

  function save() {
    // The schema trims the label, so what binds the value to it is the trimmed one.
    const typed = label.normalize("NFC").trim();
    if (kind === "server") {
      run(() => saveNoteSecret({ noteId, label, value }), done);
      return;
    }
    const checked = valueSchema.safeParse(value);
    if (!checked.success) {
      setAsk(null);
      setMessage(say(checked.error.issues[0].message));
      return;
    }
    withKey((key) =>
      startTransition(async () => {
        try {
          const sealed = await sealValue(key, value, `${noteId}:${typed}`);
          const result = await saveNoteBrowserSecret({ noteId, label, ...sealed });
          if (result.ok) {
            setMessage(null);
            done();
          } else {
            setAsk(null);
            setMessage(say(result.problem));
          }
        } catch {
          setAsk(null);
          setMessage(say("failed"));
        }
      }),
    );
  }

  // RC-45: the server opens it one last time for this browser (a web reveal, logged); the browser seals it again.
  function convert(name: string) {
    withKey((key) =>
      run(() => revealNoteSecret({ noteId, label: name }), async (plain) => {
        const sealed = await sealValue(key, plain, `${noteId}:${name}`);
        const result = await saveNoteBrowserSecret({ noteId, label: name, ...sealed });
        if (!result.ok) throw new Problem(result.problem);
        setShown(without(name));
        router.refresh();
      }),
    );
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
    const typed = label.normalize("NFC").trim();
    if (secrets.some((secret) => secret.label === typed)) setAsk({ kind: "overwrite", label: typed });
    else save();
  }

  return (
    <>
      {secrets.length === 0 ? <Text>{t("none")}</Text> : null}
      {secrets.map(({ label: name, onlyMe }) => {
        const open = name in shown && (!onlyMe || unlocked);
        return (
          <ListRow
            key={name}
            title={name}
            lockLabel={onlyMe ? t("onlyMeBadge") : undefined}
            meta={open ? shown[name] : MASK}
            action={
              <Row>
                <Button type="button" size="1" variant="soft" disabled={pending} onClick={() => toggle(name)}>
                  {open ? t("hide") : t("show")}
                </Button>
                <Button type="button" size="1" variant="soft" disabled={pending} onClick={() => copy(name)}>
                  {copied === name ? t("copied") : t("copy")}
                </Button>
                <Menu
                  small
                  disabled={pending}
                  label={t("more", { label: name })}
                  items={[
                    ...(onlyMe ? [] : [{ label: t("convert"), onSelect: () => convert(name) }]),
                    { label: t("delete"), onSelect: () => setAsk({ kind: "delete", label: name }), danger: true },
                  ]}
                />
              </Row>
            }
          />
        );
      })}
      {unlocked ? (
        <Row>
          <Text>{t("vaultOpen")}</Text>
          <Button type="button" size="1" variant="soft" onClick={lock}>
            {t("lock")}
          </Button>
        </Row>
      ) : null}
      {message ? <Text error>{message}</Text> : null}
      {adding ? (
        <Form onSubmit={submit}>
          <Row>
            <Button type="button" size="1" variant={kind === "server" ? "solid" : "soft"} aria-pressed={kind === "server"} onClick={() => setKind("server")}>
              {t("kindServer")}
            </Button>
            <Button type="button" size="1" variant={kind === "browser" ? "solid" : "soft"} aria-pressed={kind === "browser"} onClick={() => setKind("browser")}>
              {t("kindBrowser")}
            </Button>
          </Row>
          <Field label={t("label")} value={label} maxLength={80} autoComplete="off" autoFocus onChange={(event) => setLabel(event.target.value)} />
          <Field label={t("value")} type="password" value={value} autoComplete="new-password" onChange={(event) => setValue(event.target.value)} />
          <Row>
            <Button type="submit" disabled={pending || label.trim() === "" || value === ""}>
              {pending ? t("saving") : t("save")}
            </Button>
            <Button type="button" variant="soft" onClick={() => { setAdding(false); setMessage(null); }}>
              {t("cancel")}
            </Button>
          </Row>
        </Form>
      ) : (
        <Row>
          <Button type="button" size="1" variant="soft" onClick={() => setAdding(true)}>
            {t("add")}
          </Button>
        </Row>
      )}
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
      <Modal open={gate !== null} onClose={closeGate} title={vault === null ? t("vaultCreateTitle") : t("vaultUnlockTitle")} description={vault === null ? t("vaultCreateText") : t("vaultUnlockText")}>
        <Form onSubmit={submitGate}>
          <Field label={t("passphrase")} type="password" value={passphrase} autoComplete={vault === null ? "new-password" : "current-password"} onChange={(event) => setPassphrase(event.target.value)} />
          {vault === null ? <Field label={t("passphraseAgain")} type="password" value={again} autoComplete="new-password" onChange={(event) => setAgain(event.target.value)} /> : null}
          {gateMessage ? <Text error>{gateMessage}</Text> : null}
          <Row>
            <Button type="submit" disabled={pending || passphrase === ""}>
              {pending ? t("deriving") : vault === null ? t("vaultCreate") : t("vaultUnlock")}
            </Button>
            <Button type="button" variant="soft" onClick={closeGate}>
              {t("cancel")}
            </Button>
          </Row>
        </Form>
      </Modal>
    </>
  );
}
