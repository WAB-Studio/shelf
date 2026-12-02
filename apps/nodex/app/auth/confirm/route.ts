import { createSupabaseServerClient } from "@repo/supabase-auth";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isEmailAllowed } from "@/lib/auth";
import { supabaseConfig } from "@/lib/env";
import { safeNext } from "@/lib/oauth/return";

// `code` is the PKCE link; `token_hash` the template the apps still share.
const confirmSchema = z.union([
  z.object({ code: z.string().min(1) }),
  z.object({ token_hash: z.string().min(1), type: z.enum(["magiclink", "signup", "email"]) }),
]);

function redirect(request: NextRequest, path: string, headers: Headers): NextResponse {
  const response = NextResponse.redirect(new URL(path, request.url));
  headers.forEach((value, name) => response.headers.set(name, value));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

// Lands the sign-in link (RC-27) on «Mapa» or the consent `next` names, or back on /entrar saying why.
export async function GET(request: NextRequest) {
  const authHeaders = new Headers();
  const query = confirmSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  const next = safeNext(request.nextUrl.searchParams.get("next")) ?? "/";
  if (!query.success) return redirect(request, "/entrar?error=linkInvalid", authHeaders);

  const supabase = await createSupabaseServerClient(supabaseConfig, authHeaders);
  const { data, error } = "code" in query.data
    ? await supabase.auth.exchangeCodeForSession(query.data.code)
    : await supabase.auth.verifyOtp(query.data);
  if (error) {
    console.error("sign-in link verification failed", error);
    return redirect(request, "/entrar?error=linkInvalid", authHeaders);
  }
  // A link Auth sent for another app of the same project lands here signed out.
  const email = data.user?.email;
  if (!email || !(await isEmailAllowed(email))) {
    await supabase.auth.signOut();
    return redirect(request, "/entrar?error=notAllowed", authHeaders);
  }
  return redirect(request, next, authHeaders);
}
