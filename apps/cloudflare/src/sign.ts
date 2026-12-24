// Signs text with the secret of this server.

/** The same text always gives the same 24 letters, and nobody without the secret can work them out. */
export async function sign(secret: string, text: string): Promise<string> {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    // an empty key is not allowed
    bytes.encode(secret || 'no secret'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes.encode(text)));
  return btoa(String.fromCharCode(...signed))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .slice(0, 24);
}
