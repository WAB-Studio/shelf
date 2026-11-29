import { env } from "@/lib/env";
import { requestHost, servedOrigin } from "@/lib/oauth/hosts";
import { discoveryPreflight, resourceMetadataResponse } from "@repo/mcp-oauth/discovery";

export const runtime = "nodejs";

// RFC 9728: where a 401 from /mcp points. Claude on claude.ai signs in with Cerebro's own authorization server (RC-16).
export function GET(request: Request): Response {
  return resourceMetadataResponse(servedOrigin(requestHost(request), env.NEXT_PUBLIC_SITE_URL), "Cerebro");
}

export { discoveryPreflight as OPTIONS };
