// Sizes, and riders on their animals.

// How big each animal and ship is next to a person. A person is .84 tall everywhere, on foot, in a saddle or on a deck
// (1 m is about .48), so whoever is aboard is drawn at 1 / SIZE inside the model. Real sizes, a little tightened for the giants.
import type { Biped, BipedLook } from '../creatures/biped.ts';
import { biped } from '../creatures/biped.ts';
import type { HumanOptions } from '../people/human.ts';
import { rider } from '../people/human.ts';
import type { Geo } from '../shape/geo.ts';

/** Draws one model. */
export type Draw = (g: Geo) => unknown;

export const SIZE = {
  flanker: 0.94,
  jadeCrest: 1,
  duneRunner: 0.96,
  royalGuard: 1.2,
  frostclaw: 1.32,
  tyrantRider: 1.62,
  boneTyrant: 1.52,
  riverReaper: 1.55,
  breacher: 1.3,
  spinethrower: 1.25,
  powderback: 1.2,
  siegeWarden: 1.5,
  marshRanger: 1.25,
  tideRider: 1.4,
  proto: 0.54,
  dryo: 0.46,
  pachy: 0.62,
  wildRaptor: 0.58,
  raptorPet: 0.42,
  skyback: 1.42,
  skylancer: 1.45,
  skybomber: 1.25,
  stormQuetzal: 1.15,
  fishingShip: 1.6,
  transport: 1.85,
  galley: 1.65,
  fireShip: 1.65,
  cannonGalleon: 1.8,
};

export const sized =
  (t: keyof typeof SIZE, f: (g: Geo, person: number) => unknown): Draw =>
  (g) =>
    g.at(0, 0, 0, (k) => f(k, 1 / SIZE[t]), { s: SIZE[t] });

// a two-legged mount with its rider; at: where along the back the saddle sits
export const mounted = (
  t: keyof typeof SIZE,
  at: number,
  look: BipedLook,
  man: HumanOptions,
  more?: (g: Geo, r: Biped) => void,
): Draw =>
  sized(t, (k, p) => {
    const G = look.girth || 1;
    const wide = Math.min(1, Math.max(0, (0.19 * G * (look.barrel || 1) * SIZE[t] - 0.19) / 0.22));
    const r = biped(k, { ...look, tack: { ...look.tack, rs: p, lift: 0.05 * wide } });
    if (more) {
      more(k, r);
    }
    rider(k, 0, r.S.top(at) - (0.25 - 0.05 * wide) * p, at, p, { ...man, wide });
  });
