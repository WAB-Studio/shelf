const AUTHORIZE = "/oauth/authorize";

// Where a signed-out visit to the consent comes back to after /entrar: the same request, query and all.
export function authorizeReturn(query: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(name, first);
  }

  return `${AUTHORIZE}?${params}`;
}

// `next` rides a query string anyone can write, so only the consent's own path is followed: never another address.
export function safeNext(next: string | null | undefined): string | null {
  return next?.startsWith(`${AUTHORIZE}?`) ? next : null;
}
