import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

// No privileged Supabase key reaches Postgres here: the server goes through
// `DATABASE_URL` and Auth through the publishable key alone.
export const env = createEnv({
  server: {
    DATABASE_URL: z.url(),
    // Optional so a build without it passes; `lib/secrets/crypto.ts` fails closed when a secret is touched without it.
    NODEX_SECRETS_KEY: z.string().optional(),
    // The Gmail account that mails the alert of a secret Claude read (RC-43). Unset, the read is logged and not mailed.
    SMTP_USER: z.email().optional(),
    SMTP_PASS: z.string().min(1).optional(),
    // The bearer Vercel's cron sends to `/api/alertas` (RC-49). Unset, the route answers 401 to everyone.
    CRON_SECRET: z.string().min(16).optional(),
  },
  client: {
    NEXT_PUBLIC_SUPABASE_URL: z.url(),
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith("sb_publishable_"),
    NEXT_PUBLIC_SITE_URL: z.url(),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  },
  emptyStringAsUndefined: true,
});

// What Supabase Auth reads: the project and its publishable key.
export const supabaseConfig = {
  url: env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
};
