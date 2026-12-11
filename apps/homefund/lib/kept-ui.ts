"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";

// What a reload would otherwise wipe (the desktop app reloads its views): a half-typed dialog and the folds a
// screen has open. Session, not local: typed amounts never land on disk nor outlive the tab.

const PREFIX = "homefund.kept.";

function read(key: string): string | null {
  try {
    return sessionStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(PREFIX + key);
    else sessionStorage.setItem(PREFIX + key, value);
  } catch {
    // Storage refused: the state holds until the page goes.
  }
}

const foldListeners = new Set<() => void>();

function subscribeFolds(listener: () => void): () => void {
  foldListeners.add(listener);
  return () => foldListeners.delete(listener);
}

// A fold's open state for this tab; the server and the hydration pass read it closed.
export function useKeptFold(fold: string): [boolean, (open: boolean) => void] {
  const key = `fold.${fold}`;
  const open = useSyncExternalStore(subscribeFolds, () => read(key) === "1", () => false);
  const setOpen = useCallback(
    (next: boolean) => {
      write(key, next ? "1" : null);
      for (const listener of foldListeners) listener();
    },
    [key],
  );
  return [open, setOpen];
}

/**
 * The subject a form dialog is open for. Opening keeps it and drops any earlier typing; closing (save, cancel, the
 * X) drops both. After a reload the dialog opens again only if something was typed into it, never submitting.
 * `load` returns null for a subject that is gone, which leaves the dialog closed.
 */
export function useDraftTarget<T>(
  draft: string,
  initial: T | null,
  { save, load }: TargetCodec<T>,
): [T | null, (target: T | null) => void] {
  // Null until the screen opens or closes the dialog itself; until then the kept subject, if any, holds it open.
  const [chosen, setChosen] = useState<{ target: T | null } | null>(initial === null ? null : { target: initial });
  // The server and the hydration pass read nothing kept, so both paint the dialog closed.
  const saved = useSyncExternalStore(subscribeNothing, () => keptTarget(draft), () => null);

  const set = useCallback(
    (next: T | null) => {
      dropDraft(draft);
      if (next !== null) write(`${draft}.target`, save(next));
      setChosen({ target: next });
    },
    [draft, save],
  );
  return [chosen ? chosen.target : saved === null ? null : safeLoad(load, saved), set];
}

function subscribeNothing(): () => void {
  return () => {};
}

// The subject only once something was typed for it: an untouched dialog is not worth reopening.
function keptTarget(draft: string): string | null {
  return read(`${draft}.values`) === null ? null : read(`${draft}.target`);
}

function safeLoad<T>(load: (saved: string) => T | null, saved: string): T | null {
  try {
    return load(saved);
  } catch {
    return null;
  }
}

type TargetCodec<T> = { save: (target: T) => string; load: (saved: string) => T | null };

// A subject that is plain data rather than a row the screen reads again.
export function jsonTarget<T>(): TargetCodec<T> {
  return { save: (target) => JSON.stringify(target), load: (saved) => JSON.parse(saved) as T };
}

// A string subject, as an id, kept as is.
export const ID_TARGET: TargetCodec<string> = { save: (id) => id, load: (id) => id };

// "new" or one of the rows the screen holds, found again by its id.
export function rowTarget<T extends { id: string }>(rows: T[]): TargetCodec<T | "new"> {
  return {
    save: (target) => (target === "new" ? "new" : target.id),
    load: (saved) => (saved === "new" ? "new" : (rows.find((row) => row.id === saved) ?? null)),
  };
}

function dropDraft(draft: string): void {
  write(`${draft}.target`, null);
  write(`${draft}.values`, null);
}

type Kept<T> = { values: T; extra?: string };

/**
 * The typing a form left before a reload, read once as it mounts, and kept from then on. `extra` carries state a
 * form holds outside its fields (a tab, a toggle). No `draft`, as for a form some other surface raised, keeps nothing.
 */
export function useFormDraft<T extends FieldValues>(draft: string | undefined): Kept<T> | null {
  const [kept] = useState<Kept<T> | null>(() => {
    const stored = draft === undefined ? null : read(`${draft}.values`);
    if (stored === null) return null;
    try {
      return JSON.parse(stored) as Kept<T>;
    } catch {
      return null;
    }
  });
  return kept;
}

export function useKeepFormDraft<T extends FieldValues>(
  draft: string | undefined,
  form: UseFormReturn<T>,
  extra?: string,
): void {
  useEffect(() => {
    if (draft === undefined) return;
    const keep = () => write(`${draft}.values`, JSON.stringify({ values: form.getValues(), extra }));
    // A change of `extra` alone is typing too, once anything was kept.
    if (read(`${draft}.values`) !== null) keep();
    const subscription = form.watch(keep);
    return () => subscription.unsubscribe();
  }, [draft, form, extra]);
}
