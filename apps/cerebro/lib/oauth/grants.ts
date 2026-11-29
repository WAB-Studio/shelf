import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/db/client";
import { sha256Hex } from "@/lib/hash";
import { CODE_PREFIX, KEY_PREFIX, newSecret } from "@/lib/key-format";
import { withCerebroDb } from "@/lib/session";
import { challengeOf, verifierValid } from "@repo/mcp-oauth/pkce";

export type RegisteredClient = { id: string; name: string; redirectUris: string[] };

// The sweep of idle clients and of spent codes rides on the statement (`private.cerebro_register_oauth_client`).
export async function registerClient(input: { name: string; redirectUris: string[] }): Promise<string> {
  const rows = await db.execute<{ id: string }>(sql`
    select private.cerebro_register_oauth_client(${input.name}, ${sql.param(input.redirectUris)}::text[]) as id`);

  return rows[0].id;
}

// `oauth_clients` has no grant for the person: a client is read as the server, never as them.
export async function findClient(id: string): Promise<RegisteredClient | null> {
  const rows = await db.execute<{ id: string; name: string; redirect_uris: string[] }>(sql`
    select id, client_name as name, redirect_uris from cerebro.oauth_clients where id = ${id}`);

  return rows[0] ? { id: rows[0].id, name: rows[0].name, redirectUris: rows[0].redirect_uris } : null;
}

// The code leaves in clear once; the row keeps its hash. It is written as the approving person (policy
// `oauth_codes_insert`), so a code can never name another owner.
export async function issueCode(input: { clientId: string; challenge: string; redirectUri: string }): Promise<string> {
  const code = newSecret(CODE_PREFIX);
  await withCerebroDb((tx) =>
    tx.execute(sql`
      insert into cerebro.oauth_codes (owner_user_id, client_id, code_hash, code_challenge, redirect_uri)
      values ((select auth.uid()), ${input.clientId}, ${sha256Hex(code)}, ${input.challenge}, ${input.redirectUri})`),
  );

  return code;
}

// A verifier the PKCE rule refuses never reaches the database. The access token is the key the code buys:
// the same `cbk_` bearer «Claude» lists, so revoking it there disconnects the connector.
export async function exchangeCode(input: {
  code: string;
  verifier: string;
  clientId: string;
  redirectUri: string;
}): Promise<string | null> {
  if (!verifierValid(input.verifier)) return null;
  const accessToken = newSecret(KEY_PREFIX);
  const rows = await db.execute<{ owner: string | null }>(sql`
    select private.cerebro_exchange_oauth_code(
      ${sha256Hex(input.code)}, ${challengeOf(input.verifier)}, ${input.clientId}::uuid,
      ${input.redirectUri}, ${sha256Hex(accessToken)}) as owner`);

  return rows[0]?.owner ? accessToken : null;
}
