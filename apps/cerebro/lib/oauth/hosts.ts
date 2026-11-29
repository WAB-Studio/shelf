import { servedOrigin as originFor, servedOrigins as originsFor } from "@repo/mcp-oauth/hosts";

export { requestHost } from "@repo/mcp-oauth/hosts";

// Cerebro never answered on another address.
const ALSO_SERVED: string[] = [];

export function servedOrigins(siteUrl: string): string[] {
  return originsFor(siteUrl, ALSO_SERVED);
}

export function servedOrigin(host: string | null, siteUrl: string): string {
  return originFor(host, siteUrl, ALSO_SERVED);
}
