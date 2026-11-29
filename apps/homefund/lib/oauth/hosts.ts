import { servedOrigin as originFor, servedOrigins as originsFor } from "@repo/mcp-oauth/hosts";

export { requestHost } from "@repo/mcp-oauth/hosts";

// The production address HomeFund answered on before `homefund` took its place.
const ALSO_SERVED = ["our-piggy-bank.vercel.app"];

export function servedOrigins(siteUrl: string): string[] {
  return originsFor(siteUrl, ALSO_SERVED);
}

export function servedOrigin(host: string | null, siteUrl: string): string {
  return originFor(host, siteUrl, ALSO_SERVED);
}
