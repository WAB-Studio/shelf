import "server-only";

import { unavailable } from "@repo/supabase-auth/bearer";
import { after } from "next/server";

import { recordDeliveryPlace, recordIngestDelivery } from "@/db/queries/webhook-ingest";
import {
  resolveWebhookCredential,
  sessionIngestCredential,
  type ResolvedWebhookCredential,
} from "@/db/queries/webhook-credentials";
import type { EmailVerdict } from "@/lib/ingest/classify";
import { reverseGeocode } from "@/lib/ingest/geocode";
import { signedInUser } from "@/lib/supabase/access-token";
import type { WebhookPayloadInput } from "@/lib/validation/webhook";

// As `/mcp` reads it: any case, any spacing, a header typed by hand in an iOS Shortcut included.
const BEARER = /^Bearer\s+(\S+)\s*$/i;

export function bearerOf(request: Request): string | null {
  return request.headers.get("authorization")?.match(BEARER)?.[1] ?? null;
}

/**
 * The credential an ingest key opens, or the answer that refuses it: an absent,
 * unknown or revoked key all read the same generic 401, an over-limit one 429.
 */
export async function authorizeIngest(
  token: string | null,
): Promise<ResolvedWebhookCredential | Response> {
  if (!token) return Response.json({ error: "unauthorized" }, { status: 401 });
  const cred = await resolveWebhookCredential(token, "ingest");
  if (cred === null) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (cred.throttled) return Response.json({ error: "rate_limited" }, { status: 429 });
  return cred;
}

/**
 * An ingest key, or an invited person's Supabase access token as `/mcp` takes it (RF-366), resolved to their own
 * key (RF-369). A token that opens nothing is the same 401; Auth or the allow-list out of reach, a 503; a person who
 * never opened HomeFund, a 403, since signing in again would not help.
 */
export async function authorizeKeyOrSession(
  request: Request,
): Promise<{ cred: ResolvedWebhookCredential; bySession: boolean } | Response> {
  const signedIn = await signedInUser(request.headers.get("authorization"));
  if (signedIn === "unavailable") return unavailable();
  if (signedIn === null) return Response.json({ error: "unauthorized" }, { status: 401 });
  if (signedIn) {
    const cred = await sessionIngestCredential(signedIn.id);
    return cred ? { cred, bySession: true } : Response.json({ error: "no_account" }, { status: 403 });
  }
  const cred = await authorizeIngest(bearerOf(request));
  return cred instanceof Response ? cred : { cred, bySession: false };
}

// Stores the delivery as a pending proposal (RF-90) and answers its id and status.
// A `notMovement` reason (RF-196) stores it rejected instead and answers the reason.
export async function deliver(
  cred: ResolvedWebhookCredential,
  payload: WebhookPayloadInput,
  email?: EmailVerdict,
): Promise<Response> {
  try {
    const result = await recordIngestDelivery({
      ownerUserId: cred.ownerUserId,
      credentialId: cred.credentialId,
      defaultAccountId: cred.defaultAccountId,
      defaultCategoryId: cred.defaultCategoryId,
      payload,
      email,
    });

    // The place is looked up once the answer is sent, so the phone never waits on the geocoder (RF-320).
    const { located } = result;
    if (located) {
      after(async () => {
        try {
          const place = await reverseGeocode(located.latitude, located.longitude);
          if (place !== null) await recordDeliveryPlace(cred.ownerUserId, located.id, place);
        } catch {
          // The delivery stands without a place; never the coordinates in the log.
          console.error("webhook place failed", { credentialOwner: cred.ownerUserId });
        }
      });
    }

    return Response.json(
      {
        deliveryId: result.deliveryId,
        status: result.status,
        duplicate: result.duplicate,
        ...(email && !email.movement ? { reason: email.reason } : result.reason ? { reason: result.reason } : {}),
      },
      { status: 200 },
    );
  } catch {
    // Never the payload text: a bank message must not reach the server log.
    console.error("webhook ingest failed", { credentialOwner: cred.ownerUserId });
    return Response.json({ error: "unexpected" }, { status: 500 });
  }
}
