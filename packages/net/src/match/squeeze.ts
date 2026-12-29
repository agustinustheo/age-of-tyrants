// Packs a saved state into short text and back.

const MAX_UNPACKED = 32 * 1024 * 1024;

async function through(b: BlobPart, by: CompressionStream | DecompressionStream, limit = Infinity) {
  let total = 0;
  const cap = new TransformStream<Uint8Array, Uint8Array>({
    transform: (c, ctrl) =>
      (total += c.byteLength) > limit
        ? ctrl.error(new Error('Unpacked state is too large'))
        : ctrl.enqueue(c),
  });
  const r = new Response(new Blob([b]).stream().pipeThrough(by).pipeThrough(cap));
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
  return new TextDecoder().decode(
    await through(packed, new DecompressionStream('gzip'), MAX_UNPACKED),
  );
}
