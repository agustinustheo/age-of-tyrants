// Worker: sculpts and paints one dinosaur at a time and hands the finished arrays back.
import { unitGeo } from './models.js';
import { paintSkin } from './skin.js';
import { paintLivery } from './livery.js';

onmessage = ({ data: type }) => {
  if (type === '@people') {
    const livery = paintLivery();
    return postMessage({ livery }, [livery.px.buffer]);
  }
  const g = unitGeo(type);
  const attrs = Object.entries(g.attributes).map(([k, a]) => [k, a.array, a.itemSize]);
  const index = g.index.array;
  const paint = g.userData.hide ? paintSkin(g.userData.hide) : null;
  postMessage({ type, attrs, index, paint }, [
    ...attrs.map((a) => a[1].buffer),
    index.buffer,
    ...(paint ? [paint.px.buffer] : []),
  ]);
};
