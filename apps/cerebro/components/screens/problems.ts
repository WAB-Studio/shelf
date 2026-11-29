"use client";

import { useTranslations } from "next-intl";

import type { NoteOutcome } from "@/app/actions/notes";
import type { NoteFailure } from "@/lib/notes/schema";

type Keys = Parameters<ReturnType<typeof useTranslations<"problems">>>[0];

/** Says in Spanish why a write was refused or a form did not pass; never the value that tripped it (RC-26). */
export function useProblems() {
  const t = useTranslations("problems");
  const failure = (found: NoteFailure) => (found.kind ? t("secret", { line: found.line, kind: t(`kinds.${found.kind}`) }) : t(found.code as Keys));
  const refusal = (failed: Exclude<NoteOutcome<unknown>, { ok: true }>) => ("failure" in failed ? failure(failed.failure) : t(failed.reason as Keys));
  return { failure, refusal };
}
