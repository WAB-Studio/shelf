import { registerClient } from "@/lib/oauth/grants";
import { callerAddress, claimRegistration, tooMany } from "@/lib/oauth/throttle";
import { cors } from "@repo/mcp-oauth/cors";
import { registrationPreflight, registrationResponse } from "@repo/mcp-oauth/register";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const claim = await claimRegistration(callerAddress(request));
  if (!claim.ok) return tooMany(claim.retryAfter);

  try {
    return await registrationResponse(await request.json().catch(() => null), registerClient);
  } catch (error) {
    console.error("client registration failed", error);
    return new Response(JSON.stringify({ error: "server_error" }), {
      status: 500,
      headers: { ...cors("POST"), "Cache-Control": "no-store", "Content-Type": "application/json" },
    });
  }
}

export { registrationPreflight as OPTIONS };
