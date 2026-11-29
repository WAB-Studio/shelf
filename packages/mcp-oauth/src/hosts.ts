// The hosts an app answers on. The connector URL a person types may be an old production address while
// `siteUrl` already names the new one; issuer, resource metadata and the resource a request names all follow
// the host the request came on, for these hosts and no other.
export function servedOrigins(siteUrl: string, alsoServed: readonly string[]): string[] {
  const site = new URL(siteUrl);

  return [site.origin, ...alsoServed.filter((host) => host !== site.host).map((host) => `https://${host}`)];
}

// The origin to answer with: the request's own when the app serves it, else the configured one.
export function servedOrigin(host: string | null, siteUrl: string, alsoServed: readonly string[]): string {
  const origins = servedOrigins(siteUrl, alsoServed);

  return origins.find((origin) => new URL(origin).host === host) ?? origins[0];
}

export function requestHost(request: { headers: { get(name: string): string | null }; url: string }): string {
  return request.headers.get("host") ?? new URL(request.url).host;
}
