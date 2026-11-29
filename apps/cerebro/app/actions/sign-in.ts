"use server";

import { createSupabaseServerClient } from "@repo/supabase-auth";
import { redirect } from "next/navigation";

import { isEmailAllowed } from "@/lib/auth";
import { signInCodeSchema, signInEmailSchema } from "@/lib/email";
import { env, supabaseConfig } from "@/lib/env";
import { safeNext } from "@/lib/oauth/return";

export type SendCodeResult = { ok: true } | { ok: false; error: "emailInvalid" | "notAllowed" | "sendFailed" | "rateLimited" };

export type VerifyCodeResult = { ok: false; error: "emailInvalid" | "notAllowed" | "codeInvalid" | "rateLimited" };

// The consent the link returns to, as a query; nothing else is carried.
function confirmNext(next: string | null): string {
  const safe = safeNext(next);
  return safe === null ? "" : `?next=${encodeURIComponent(safe)}`;
}

// Asks for the sign-in code (RC-27). Sign-up stays closed: only a listed address is asked of Auth, and Auth creates no user.
export async function sendSignInCode(email: string, next: string | null): Promise<SendCodeResult> {
  const parsed = signInEmailSchema.safeParse(email);
  if (!parsed.success) return { ok: false, error: "emailInvalid" };
  if (!(await isEmailAllowed(parsed.data))) return { ok: false, error: "notAllowed" };

  const supabase = await createSupabaseServerClient(supabaseConfig);
  const { error } = await supabase.auth.signInWithOtp({ email: parsed.data, options: { shouldCreateUser: false, emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm${confirmNext(next)}` } });
  if (error) {
    console.error("sign-in code request failed", error);
    return { ok: false, error: error.status === 429 ? "rateLimited" : "sendFailed" };
  }
  return { ok: true };
}

// Spends the code once and lands on «Mapa», or on the consent `next` names (RC-16); a refusal comes back as a value, a success never returns.
export async function verifySignInCode(email: string, code: string, next: string | null): Promise<VerifyCodeResult> {
  const parsedEmail = signInEmailSchema.safeParse(email);
  const parsedCode = signInCodeSchema.safeParse(code);
  if (!parsedEmail.success) return { ok: false, error: "emailInvalid" };
  if (!parsedCode.success) return { ok: false, error: "codeInvalid" };
  // A code asked of Auth for another app of the same project must not open this one.
  if (!(await isEmailAllowed(parsedEmail.data))) return { ok: false, error: "notAllowed" };

  const supabase = await createSupabaseServerClient(supabaseConfig);
  const { error } = await supabase.auth.verifyOtp({ email: parsedEmail.data, token: parsedCode.data, type: "email" });
  if (error) {
    console.error("sign-in code verification failed", error);
    return { ok: false, error: error.status === 429 ? "rateLimited" : "codeInvalid" };
  }
  redirect(safeNext(next) ?? "/");
}
