// What happened in the simulation, as messages, sounds and effects.
import type { EventOf, EventType, GameEvent, ResourceKey } from '@tyrants/sim';
import { AGES, BUILDINGS, FARM_LEAVES, TECHS, UNITS } from '@tyrants/sim';
import type { SoundName } from '../audio/effects.ts';
import { heat } from '../audio/music.ts';
import { play } from '../audio/play.ts';
import { STRIKES_AFTER } from '../view/units.ts';
import { howToLook, mayCall, tellCall } from './call.ts';
import type { Battle } from './game.ts';

export type Alarm = EventOf<'alarm'> & {
  /** The tick on which the player first jumped to it. */
  seen?: number;
};

/** Events that only matter for the eye and the ear. They are dropped when too many come at once. */
const NOISE: readonly EventType[] = ['clash', 'shot', 'boom', 'work', 'chant', 'heal'];
const WORK: Partial<Record<EventOf<'work'>['k'], SoundName>> = {
  tree: 'tree',
  gold: 'gold',
  stone: 'stone',
  build: 'build',
};

export function tellNews(g: Battle): void {
  let news = g.w.ev;
  if (news.length > 300) {
    news = news.filter((e) => !NOISE.includes(e.t));
  }
  g.w.ev = [];
  for (const e of news) {
    g.v.event(e);
    if ('x' in e && g.v.inView(e.x, e.z, 2) && g.v.seesSpot(e.x, e.z)) {
      sound(g, e, (g.v.screen(e.x, 0, e.z)[0] / innerWidth) * 1.6 - 0.8);
    }
    tell(g, e);
  }
}

/** What is heard near the camera. */
export function sound(g: Battle, e: GameEvent, pan: number): void {
  switch (e.t) {
    case 'clash':
      play(e.b ? 'thud' : 'clash', pan);
      heat.v += 0.5;
      break;
    case 'shot':
      play(e.kind === 'cannon' ? 'cannon' : e.kind === 'fire' ? 'splash' : 'arrow', pan);
      heat.v += 0.3;
      break;
    case 'boom':
      play('boom', pan);
      break;
    case 'work':
      if (e.k === 'fish') {
        play('fish', pan, 1, STRIKES_AFTER / g.speed);
      } else {
        play(WORK[e.k] ?? 'farm', pan);
      }
      break;
    case 'die': {
      const d = UNITS[e.type];
      if (d.cat === 'ship') {
        play('ruin', pan, 0.7);
      } else if (d.r > 0.9) {
        play('fall', pan);
      } else if (d.domain === 'air') {
        play('ptero', pan, 1.5);
      } else if (d.cat === 'animal') {
        play('raptor', pan, 1.6);
      } else {
        play('die', pan);
      }
      break;
    }
    case 'ruin':
      play('ruin', pan);
      break;
    case 'chant':
      play('chant', pan);
      break;
  }
}

/** What the player is told, wherever they look. */
function tell(g: Battle, e: GameEvent): void {
  const { w, me, ui } = g;
  const mine = 'p' in e && e.p === me;
  switch (e.t) {
    case 'age': {
      const p = w.players[e.p];
      if (mine) {
        play('age');
        ui.log(`You have reached the ${AGES[p.age]}.`);
      } else if (p.id) {
        ui.log(`${p.name} has reached the ${AGES[p.age]}.`, w.foe(me, p.id));
      }
      break;
    }
    case 'tech':
      if (mine) {
        play('tech');
        ui.log(`${TECHS[e.id].name} is complete.`);
      }
      break;
    case 'built':
      if (mine && !BUILDINGS[e.type].wall && e.type !== 'farm') {
        play('built');
        ui.log(`${BUILDINGS[e.type].name} built.`);
      }
      break;
    case 'trained':
      if (mine) {
        play('trained');
      }
      break;
    case 'alarm':
      if (mine) {
        raiseAlarm(g, e);
      }
      break;
    case 'call':
      tellCall(g, e);
      break;
    case 'housed':
      if (mine) {
        g.say('Build more houses: your population is at its limit.', 'no');
      }
      break;
    case 'hint':
      if (mine) {
        advise(g, e);
      }
      break;
    case 'fallow':
      if (mine) {
        g.say('A farm lies fallow. You need more wood to reseed it.');
      }
      break;
    case 'converted':
      play('relic');
      if (mine || e.old === me) {
        ui.log(mine ? 'An enemy has joined you.' : 'One of your units was converted.', !mine);
      }
      break;
    case 'relic':
      if (mine) {
        play('relic');
        ui.log('The relic is safe in your shrine.');
      }
      break;
    case 'herd':
      if (mine) {
        play('raptor');
      }
      break;
    case 'refused':
      if (mine) {
        g.say(e.why, 'no');
      }
      break;
    case 'hold': {
      play('alarm');
      const what = e.why === 'wonder' ? 'finished a Wonder' : 'every relic';
      const text =
        e.why === 'wonder'
          ? `${mine ? 'You have' : `${w.players[e.p].name} has`} ${what}`
          : `${mine ? 'You hold' : `${w.players[e.p].name} holds`} ${what}`;
      ui.log(`${text}. 200 seconds remain.`, !mine);
      break;
    }
    case 'standoff':
      play(e.on ? 'alarm' : 'relic');
      ui.log(STANDOFF[e.on ? 'on' : 'off'], e.on);
      break;
    case 'defeat': {
      const how =
        e.why === 'town'
          ? `: ${mine ? 'your' : 'their'} last Town Center fell before the Fang Age.`
          : '.';
      ui.log(`${mine ? 'You have' : `${w.players[e.p].name} has`} been defeated${how}`, mine);
      if (mine && !w.over) {
        g.finish({ won: false, why: e.why });
      }
      break;
    }
    case 'over':
      g.finish({ won: e.team === w.players[me].team, why: e.why });
      break;
  }
}

/** A countdown starts when no side can build a Wonder any more, and stops when one can again. */
export const STANDOFF = {
  on: 'No side can rebuild. The side with the most units and finished buildings wins in 5 minutes.',
  off: 'A side can rebuild again. The countdown has stopped.',
};

const CAMP: Record<ResourceKey, string> = {
  f: 'The way home with food is long. A mill close to it saves time.',
  w: 'The way home with wood is long. A lumber camp by the trees saves time.',
  g: 'The way home with gold is long. A mining camp by the vein saves time.',
  s: 'The way home with stone is long. A mining camp by the rocks saves time.',
};

/** What villagers and buildings that work by themselves have to say. */
function advise(g: Battle, e: EventOf<'hint'>): void {
  const p = g.w.players[g.me];
  switch (e.what) {
    case 'camp':
      g.ui.log(CAMP[e.k ?? 'w']);
      break;
    case 'food': {
      const leaves = p.plan?.focus && FARM_LEAVES[p.plan.focus];
      const wood = (g.w.bCost(p, 'farm').w ?? 0) + (leaves ?? 0);
      g.ui.log(
        g.w.bldOk(p, 'farm')
          ? 'No food is left near your town. Build a mill, then villagers can farm.'
          : leaves === undefined
            ? 'No food is left near your town. Build farms, or have free villagers gather food.'
            : `No food is left near your town. Villagers lay out a farm when you have ${wood} wood.`,
      );
      break;
    }
    case 'houses':
      g.ui.log('Repeat training waits: build more houses.');
      break;
    case 'ready':
      play('coin');
      g.ui.log(`You can pay for the ${AGES[p.age + 1]} now.`);
      break;
  }
}

function raiseAlarm(g: Battle, e: EventOf<'alarm'>): void {
  g.alarm = e;
  g.ui.ping(e.x, e.z);
  if (!g.v.inView(e.x, e.z, -2)) {
    play('alarm');
    if (g.w.time - g.alarmT > 15) {
      const who = e.b ? 'town is' : 'units are';
      const call = mayCall(g) ? ', or N to call your allies' : '';
      g.ui.log(`Your ${who} under attack! ${howToLook(call)}`, true);
    }
    g.alarmT = g.w.time;
  }
  heat.v += 4;
}
