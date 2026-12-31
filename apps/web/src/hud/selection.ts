// The panel in the middle: one unit or building in detail, or all that are selected.
import type { NatureModel } from '@tyrants/models';
import type {
  Biome,
  Building,
  Fighter,
  Job,
  Player,
  Resource,
  ResourceKey,
  ResourceType,
  Unit,
  UnitId,
} from '@tyrants/sim';
import { AGES, BUILDINGS, DOM, FACTIONS, MAPS, RES, TECHS, UNITS } from '@tyrants/sim';
import type { Battle } from '../game/game.ts';
import { esc, readable } from '../page/dom.ts';
import { svg } from '../page/glyphs.ts';
import { natureIcon, unitIcon } from '../view/sprites/icons.ts';
import { lookAfter, lookOf } from '../view/stages.ts';
import { portrait, statsLine } from './parts.ts';
import { GIVES, ORDER, symbol } from './resources.ts';

const NAME: Record<ResourceType, string> = {
  tree: 'Tree',
  berry: 'Berry Bush',
  gold: 'Gold Vein',
  stone: 'Stone Outcrop',
  fish: 'Shoal of Fish',
  carcass: 'Carcass',
  relic: 'Amber Relic',
};
const TREE: Record<Biome, NatureModel> = {
  desert: 'palm',
  snow: 'pine',
  steppe: 'oak',
  forest: 'oak',
};
/** Most pictures in the panel, and most jobs of a queue. */
const MANY = 44;
const JOBS = 11;

export function selectionPanel(g: Battle): string {
  const es = [...g.sel].flatMap((i) => g.w.get(i) ?? []);
  if (es.length > 1) {
    return `<div class="many">${es
      .slice(0, MANY)
      .map((e) => (e.k === 'r' ? '' : small(g, e)))
      .join('')}</div>`;
  }
  const [e] = es;
  return !e ? '' : e.k === 'r' ? resource(g, e) : fighter(g, e);
}

const small = (g: Battle, e: Fighter): string =>
  `<button type="button" class="c" data-u="${e.id}" data-tip="${esc(g.w.S(e).name)}"><img alt="" src="${portrait(g.w, e)}"><u><i style="width:${Math.round((e.hp / e.max) * 20) * 5}%"></i></u>${e.k === 'b' && e.rep && e.owner === g.me ? `<s>${svg('again')}</s>` : ''}</button>`;

/** Who can fish it. */
function shoal(g: Battle, e: Resource): string {
  for (let z = -1; z <= 1; z++) {
    for (let x = -1; x <= 1; x++) {
      if (g.w.nav.pass(e.x + x, e.z + z, DOM.land, -1)) {
        return 'Villagers can fish here from the shore. So can fishing boats.';
      }
    }
  }
  return 'Too far from the shore for villagers. It needs a fishing boat.';
}

function resource(g: Battle, e: Resource): string {
  let picture: string;
  let about: string;
  if (e.type === 'relic') {
    picture = natureIcon('relic');
    about = note(
      'A shaman can carry it to a shrine, where it yields gold. Hold every relic for 200 seconds to win.',
    );
  } else {
    const k = GIVES[e.type];
    picture =
      e.type === 'carcass'
        ? unitIcon(e.a ?? 'dryo')
        : natureIcon(
            e.type === 'tree'
              ? TREE[MAPS[g.w.map.kind].biome]
              : e.type === 'berry'
                ? 'bush'
                : e.type,
          );
    about = `<div class="stats"><span>${symbol(k)}${Math.ceil(e.amt)} ${RES[k].toLowerCase()} left</span></div>${e.type === 'fish' ? note(shoal(g, e)) : ''}`;
  }
  return `<div class="face"><div><img alt="" src="${picture}"></div></div><div class="about"><h3>${NAME[e.type]}</h3>${about}</div>`;
}

function healthBar(e: Fighter): string {
  const f = e.hp / e.max;
  return `<div class="hp${f < 0.3 ? ' low' : f < 0.6 ? ' mid' : ''}"><i style="width:${f * 100}%"></i></div>`;
}

function fighter(g: Battle, e: Fighter): string {
  const { w } = g;
  const o = w.players[e.owner];
  const stats = w.S(e);
  const mine = e.owner === g.me || !!g.show; // who watches may know everything
  const armed = e.k === 'u' || w.S(e).arrows;
  const owner = e.owner
    ? `<b style="color:${readable(o.color, '#86a9f5')}">${esc(o.name)}</b>${g.show ? '' : `, ${FACTIONS[o.faction].name}`}`
    : e.k === 'u' && UNITS[e.type].cat === 'animal'
      ? 'Wild'
      : '';
  const inside = mine && e.gar?.length ? `. ${e.gar.length} garrisoned` : '';
  const desc = (e.k === 'u' ? UNITS[e.type] : BUILDINGS[e.type]).desc;
  const doing = (mine && (e.k === 'u' ? unitNote(g, e) : buildingNote(g, e))) || note(esc(desc));
  return `<div class="face"><div><img alt="" src="${portrait(w, e)}"></div>${healthBar(e)}<small>${Math.ceil(e.hp)} / ${e.max}</small></div><div class="about"><h3>${esc(stats.name)}</h3><p>${owner}${inside}</p>${statsLine(armed ? stats : { ...stats, atk: 0, range: 0 }, true)}${doing}</div>`;
}

const note = (text: string): string => `<p class="note">${text}</p>`;
const holding = (k: ResourceKey, text: string): string =>
  `<div class="stats"><span>${symbol(k)}${text}</span></div>`;
const progress = (text: string, part: number): string =>
  `<div class="prog">${text}<div><i style="width:${part * 100}%"></i></div></div>`;

/** What one of the player's own units carries. */
function unitNote(g: Battle, u: Unit): string {
  const aboard = g.w.cargo(u).length;
  if (aboard) {
    return note(`${aboard} of ${UNITS[u.type].cap} aboard.`);
  }
  return u.carry && u.carry.n >= 1
    ? holding(u.carry.k, `Carrying ${u.carry.n | 0} ${RES[u.carry.k].toLowerCase()}`)
    : '';
}

/** What one of the player's own buildings is busy with. */
function buildingNote(g: Battle, b: Building): string {
  if (!b.done) {
    return progress(`Under construction, ${Math.round(b.prog * 100)}%`, b.prog);
  }
  if (b.q.length || b.rep) {
    return queue(g, b);
  }
  if (b.type === 'farm') {
    return holding('f', `${Math.ceil(b.food)} food left`);
  }
  return b.type === 'shrine' && b.relics ? note(`Relics held: ${b.relics}`) : '';
}

function queue(g: Battle, b: Building): string {
  const p = g.w.players[b.owner];
  const now = b.q.at(0);
  const again = b.rep && !g.show ? repeats(p, b.rep) : '';
  if (!now) {
    return b.rep
      ? `<div class="queue"><div class="prog">${waits(g, p, b.rep)}</div>${again}</div>`
      : '';
  }
  const time = now.k === 'u' ? UNITS[now.id].time : TECHS[now.id].time;
  const name = now.k === 'u' ? p.us[now.id].name : TECHS[now.id].name;
  return `<div class="queue">${progress(
    esc(name) + (b.held ? ' waits for houses' : ''),
    Math.min(1, now.t / (time ?? 1)),
  )}${b.q
    .slice(0, JOBS)
    .map((q, i) => job(p, q, i, !g.show))
    .join('')}${again}</div>`;
}

/** The unit a building trains again and again, at the end of its queue. */
const repeats = (p: Player, type: UnitId): string =>
  `<button type="button" class="c again" data-rep data-tip="Repeats: ${esc(p.us[type].name)}" data-d="It is trained again whenever you can pay for it and there is room. Click to stop."><img alt="" src="${unitIcon(lookOf(p, type), p.color)}"><s>${svg('again')}</s></button>`;

/** What keeps a building from training the next one. */
function waits(g: Battle, p: Player, type: UnitId): string {
  const name = esc(p.us[type].name);
  if (p.pop + UNITS[type].pop > p.cap) {
    const most = g.w.cfg.popCap ?? 200;
    return `${name}: ${p.cap < most ? 'waits for houses' : 'your population is at its limit'}`;
  }
  const { cost } = p.us[type];
  const short = ORDER.filter((k) => p.res[k] < (cost[k] ?? 0)).map((k) => RES[k].toLowerCase());
  return `${name}: waits ${short.length ? `for ${short.join(' and ')}` : p.plan?.save ? `while you save for the ${AGES[p.age + 1]}` : 'its turn'}`;
}

function job(p: Player, q: Job, i: number, mine: boolean): string {
  const name = q.k === 'u' ? UNITS[q.id].name : TECHS[q.id].name;
  const look = q.k === 'u' ? lookOf(p, q.id) : lookAfter(TECHS[q.id]);
  const picture = look
    ? `<img alt="" src="${unitIcon(look, p.color)}">`
    : svg((q.k === 't' && TECHS[q.id].icon) || 'star');
  return `<button type="button" class="c" data-q="${i}" data-tip="${mine ? 'Cancel ' : ''}${esc(name)}">${picture}</button>`;
}
