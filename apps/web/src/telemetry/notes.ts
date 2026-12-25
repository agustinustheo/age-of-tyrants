// The facts that go along with a report. Never names, chat, typed text or room codes.
import type { Facts, Notes } from '@tyrants/telemetry';
import type { Game } from '../game/game.ts';

export const screenSize = (): string => `${innerWidth}x${innerHeight}`;
export const touch = (): boolean => matchMedia('(pointer: coarse)').matches;

export function notesOf(g: Game | undefined): Notes {
  const device: Facts = {
    screen: screenSize(),
    pixels: devicePixelRatio,
    touch: touch(),
    ...(g?.v && { graphics: graphicsOf(g.v.r.getContext()) }),
  };
  const tags: Facts = { place: g?.place.at ?? 'start' };
  const w = g?.w;
  if (!g || !w) {
    return { tags, battle: {}, device };
  }
  const { map, size, seed, players, start } = w.cfg;
  return {
    tags: { ...tags, map, size, mode: g.net ? 'friends' : g.show ? 'watch' : 'solo' },
    battle: {
      seed,
      tick: w.tick,
      start: start ?? 'standard',
      speed: g.speed,
      player: g.me,
      players: players
        .map((p) => `${p.faction}, side ${p.team}, ${p.ai ? `${p.ai} computer` : 'person'}`)
        .join('; '),
      units: w.units.length,
      buildings: w.blds.length,
      ...(g.net && { host: g.net.host, repairs: g.net.resynced ?? 0 }),
    },
    device,
  };
}

const known = new WeakMap<object, string>();
/** The name of the graphics chip. */
function graphicsOf(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  let name = known.get(gl);
  if (name === undefined) {
    const about = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(
      gl.getParameter(about ? about.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? 'unknown',
    );
    known.set(gl, name);
  }
  return name;
}
