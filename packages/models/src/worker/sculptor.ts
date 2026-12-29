// Worker: sculpts and paints one dinosaur at a time and hands the finished arrays back.
import { forgetUnit, unitGeo } from '../library.ts';
import { paintLivery } from '../paint/livery.ts';
import { paintSkin } from '../paint/skin.ts';
import type { Made, Wanted } from './messages.ts';

const send = (made: Made, buffers: ArrayBufferLike[]) =>
  postMessage(made, { transfer: buffers as ArrayBuffer[] });

onmessage = ({ data: type }: MessageEvent<Wanted>) => {
  if (type === '@people') {
    const livery = paintLivery();
    send({ livery }, [livery.px.buffer]);
    return;
  }
  const g = unitGeo(type);
  const attrs = Object.entries(g.attributes).map(([k, a]): [string, Float32Array, number] => [
    k,
    a.array as Float32Array,
    a.itemSize,
  ]);
  const index = g.index?.array as Uint16Array | Uint32Array;
  const paint = g.userData.hide ? paintSkin(g.userData.hide) : null;
  g.userData.hide = null;
  forgetUnit(type);
  send({ type, attrs, index, paint }, [
    ...attrs.map((a) => a[1].buffer),
    index.buffer,
    ...(paint ? [paint.px.buffer] : []),
  ]);
};
