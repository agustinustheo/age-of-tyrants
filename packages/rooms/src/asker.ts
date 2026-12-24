// Who is asking: which website the page came from, and from which address on the internet.

/**
 * Browsers say which website a page came from (`origin`). Other websites may not use the server, unless they are in the
 * list. `hosts` are the names under which the page reached the server.
 */
export function sameSite(
  origin: string | null | undefined,
  hosts: readonly (string | null | undefined)[],
  allowed: readonly string[],
): boolean {
  if (!origin || allowed.includes('*') || allowed.includes(origin)) {
    return true;
  }
  return URL.canParse(origin) && hosts.includes(new URL(origin).host);
}

/** The network of an IPv6 address, because one home has very many of them. IPv4 stays as it is. */
export function home(address: string): string {
  const a = address.replace(/^::ffff:(?=\d+\.)/i, '');
  if (!a.includes(':')) {
    return a;
  }
  const [head, tail] = a.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const gap = Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0');
  return [...left, ...gap, ...right].slice(0, 4).join(':');
}
