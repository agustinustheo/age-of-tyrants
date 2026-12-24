// Packs a saved state into short text and back.

async function through(bytes: BlobPart, by: CompressionStream | DecompressionStream) {
  const r = new Response(new Blob([bytes]).stream().pipeThrough(by));
  return new Uint8Array(await r.arrayBuffer());
}

export async function squeeze(text: string): Promise<string> {
  const b = await through(text, new CompressionStream('gzip'));
  let s = '';
  for (let i = 0; i < b.length; i += 8192) {
    s += String.fromCharCode(...b.subarray(i, i + 8192));
  }
  return btoa(s);
}

export async function unsqueeze(s: string): Promise<string> {
  const packed = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await through(packed, new DecompressionStream('gzip')));
}
