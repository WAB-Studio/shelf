import "server-only";

import { accessTokenVerifier } from "@repo/supabase-auth/bearer";

import { isEmailAllowed } from "@/db/queries/allowlist";
import { env } from "@/lib/env";

// One verifier for every door that takes an invited person's access token (RF-366, RF-369), so the project's
// signing keys are fetched once per server.
export const signedInUser = accessTokenVerifier(
  { url: env.NEXT_PUBLIC_SUPABASE_URL, publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
  isEmailAllowed,
);
