import { env } from "@/lib/env";
import { requestHost, servedOrigin } from "@/lib/oauth/hosts";
import { authorizationServerResponse, discoveryPreflight } from "@repo/mcp-oauth/discovery";

export const runtime = "nodejs";

export function GET(request: Request): Response {
  return authorizationServerResponse(servedOrigin(requestHost(request), env.NEXT_PUBLIC_SITE_URL));
}

export { discoveryPreflight as OPTIONS };
