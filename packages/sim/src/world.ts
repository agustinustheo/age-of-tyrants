// The whole state of a battle. The rules live in the files beside this one, as functions that take the World.
// No rendering or DOM: it runs without a page, and the same config and orders give the same battle everywhere.
import { execUntrusted } from './commands.ts';
import type { WorldCopy } from './copy.ts';
import { copyWorld, pasteWorld } from './copy.ts';
import { heightAt } from './damage.ts';
import type { BuildingId, FormationId, TechId, UnitId } from './data/ids.ts';
import type { BuildingStats, Cost, TechDef, UnitStats } from './data/types.ts';
import { kill } from './death.ts';
import { addBuilding, addRes, addUnit, removeRes } from './entities.ts';
import { Finds } from './finds.ts';
import { cargo } from './garrison.ts';
import type { Limits } from './limits.ts';
import { limitsOf } from './limits.ts';
import { generateMap } from './map/generate.ts';
import type { Random } from './map/random.ts';
import { rng } from './map/random.ts';
import type { GameMap } from './map/types.ts';
import { canHit, moveGroup } from './orders.ts';
import { Nav } from './path.ts';
import { canPlace } from './placement.ts';
import { bCost, bldOk, can, researching, tCost, techOk, techsAt, unitOk } from './rules.ts';
import { checksum, reloadWorld, restore, saveWorld } from './save.ts';
import { nature, newPlayer, populate } from './setup.ts';
import { sees, updateSight } from './sight.ts';
import { smart } from './smart.ts';
import { rebuildGrid } from './space.ts';
import { computeStats } from './stats.ts';
import { stepWorld } from './step.ts';
import type {
  Answer,
  BattleConfig,
  Building,
  Command,
  Entity,
  Fighter,
  GameEvent,
  MoveKind,
  Player,
  Projectile,
  Resource,
  ResourceType,
  SavedWorld,
  Unit,
  UntrustedCommand,
  Verdict,
} from './types.ts';

export class World {
  readonly cfg: BattleConfig;
  /** Tiles along one side. Tile (x, z) has index z * N + x. */
  readonly N: number;
  readonly limits: Limits;
  /** The only source of chance in a battle. */
  readonly R: Random;
  readonly map: GameMap;
  nav: Nav;
  /** Id of what stands on each tile, or 0. */
  readonly occ: Int32Array;
  ents = new Map<number, Entity>();
  units: Unit[] = [];
  blds: Building[] = [];
  ress: Resource[] = [];
  /** The same by where they are. */
  finds: Finds;
  projs: Projectile[] = [];
  /** What happened since the page last looked. The page empties it. */
  ev: GameEvent[] = [];
  /** Next id. Units, buildings, resources and shots share it. */
  nid = 1;
  tick = 0;
  /** Seconds. */
  time = 0;
  /** From a dead animal to its carcass. */
  remap = new Map<number, number>();
  over: Verdict | null = null;
  /** Tiles the path search may still visit this tick. */
  budget = 0;
  /** Seconds left for a player holding a Wonder or every relic, by player number and reason. */
  hold: Record<string, number> = {};
  /** Seconds left when nobody can grow again, or 0. */
  standoff = 0;
  /** The grid behind forNear: cells along one side, first unit of each cell, next unit in the same cell. */
  readonly HC: number;
  readonly head: Int32Array;
  readonly cellTeam: Int16Array;
  usedCells: Int32Array;
  usedCount = 0;
  nxt: Int32Array;
  readonly BC: number;
  readonly bHead: Int32Array;
  readonly bCellTeam: Int16Array;
  bNxt: Int32Array;
  bVer = 0;
  bGridVer = -1;
  /** Player 0 is nature. */
  readonly players: Player[];
  /** Shapes of what a unit sees, by half-tile radius. */
  readonly circles: (Int16Array | undefined)[] = [];
  readonly bVis: { ver: number; vis: Uint8Array }[] = [];

  constructor(cfg: BattleConfig, load?: SavedWorld | null) {
    this.cfg = cfg;
    this.N = cfg.size;
    this.limits = limitsOf(cfg);
    this.R = rng(cfg.seed ^ 0x5bd1e995);
    this.map = generateMap(cfg.map, cfg.size, cfg.players.length, cfg.seed, cfg.land);
    this.nav = new Nav(this.N, this.map.ter);
    this.finds = new Finds(this.N);
    this.occ = new Int32Array(this.N * this.N);
    this.HC = Math.ceil(this.N / 2);
    this.head = new Int32Array(this.HC * this.HC).fill(-1);
    this.cellTeam = new Int16Array(this.HC * this.HC);
    this.usedCells = new Int32Array(256);
    this.nxt = new Int32Array(256);
    this.BC = Math.ceil(this.N / 16);
    this.bHead = new Int32Array(this.BC * this.BC).fill(-1);
    this.bCellTeam = new Int16Array(this.BC * this.BC);
    this.bNxt = new Int32Array(256);
    this.players = [nature(), ...cfg.players.map((seat, i) => newPlayer(cfg, seat, i + 1))];
    for (const p of this.players) {
      if (p.id) {
        computeStats(this, p);
      }
    }
    if (load) {
      restore(this, load);
    } else {
      populate(this);
    }
    this.nav.regions();
    this.hash();
    for (const p of this.players) {
      if (p.id) {
        updateSight(this, p);
      }
    }
  }

  // ---- looking things up
  get(id: number): Entity | undefined {
    return this.ents.get(id);
  }

  getBuilding(id: number): Building | undefined {
    const e = this.ents.get(id);
    return e?.k === 'b' ? e : undefined;
  }

  getUnit(id: number): Unit | undefined {
    const e = this.ents.get(id);
    return e?.k === 'u' ? e : undefined;
  }

  target(u: Unit, id: number): Entity | undefined {
    const t = u._t;
    return t && t.id === id && !t.dead ? t : (u._t = this.ents.get(id));
  }

  /** A unit or building as its owner has it. */
  S(e: Unit): UnitStats;
  S(e: Building): BuildingStats;
  S(e: Fighter): UnitStats | BuildingStats;
  S(e: Fighter): UnitStats | BuildingStats {
    return (
      e._s ?? (e.k === 'u' ? this.players[e.owner].us[e.type] : this.players[e.owner].bs[e.type])
    );
  }

  /** Are players a and b against each other? */
  foe(a: number, b: number): boolean {
    return this.players[a].team !== this.players[b].team;
  }

  height(x: number, z: number): number {
    return heightAt(this, x, z);
  }

  sees(pid: number, t: Entity): boolean {
    return sees(this, pid, t);
  }

  cargo(e: Fighter): Unit[] {
    return cargo(this, e);
  }

  // ---- what a player may do: a reason, or null when nothing stands in the way
  can(p: Player, cost: Cost): boolean {
    return can(p, cost);
  }

  bCost(p: Player, type: BuildingId): Cost {
    return bCost(p, type);
  }

  tCost(p: Player, id: TechId): Cost {
    return tCost(p, id);
  }

  bldOk(p: Player, type: BuildingId): string | null {
    return bldOk(this, p, type);
  }

  unitOk(p: Player, type: UnitId): string | null {
    return unitOk(p, type);
  }

  techOk(p: Player, id: TechId): string | null {
    return techOk(this, p, id);
  }

  techsAt(p: Player, bld: BuildingId): TechDef[] {
    return techsAt(p, bld);
  }

  researching(p: Player, id: TechId): boolean {
    return researching(this, p, id);
  }

  canPlace(type: BuildingId, tx: number, tz: number, rot: 0 | 1, pid: number): boolean {
    return canPlace(this, type, tx, tz, rot, pid);
  }

  canHit(u: Unit, t: Entity): boolean {
    return canHit(u, t);
  }

  // ---- playing
  /** An order from a player. With dry set nothing changes and the answer says what the order would do. */
  exec(pid: number, c: Command, dry = false): Answer {
    return execUntrusted(this, pid, c, dry);
  }

  /** The same for an order that came over the network. */
  execUntrusted(pid: number, c: UntrustedCommand, dry = false): Answer {
    return execUntrusted(this, pid, c, dry);
  }

  /** One tick, DT seconds. */
  step(): void {
    stepWorld(this);
  }

  /** Forget where units were and look again: after moving or adding units by hand. */
  hash(): void {
    rebuildGrid(this);
  }

  look(p: Player): void {
    updateSight(this, p);
  }

  // ---- saving
  save(): SavedWorld {
    return saveWorld(this);
  }

  /** Start again from a saved state in place, so that everyone in a network match is in step. */
  reload(s: SavedWorld): void {
    reloadWorld(this, s);
  }

  /** Everything about the battle at this moment, for someone who joins in without the others noticing. */
  copy(): WorldCopy {
    return copyWorld(this);
  }

  /** Goes on from a copy in place. It has to come from readCopy when another computer made it. */
  paste(copy: WorldCopy): void {
    pasteWorld(this, copy);
  }

  /** A number that differs as soon as two copies of a match do. */
  sum(): number {
    return checksum(this);
  }

  // ---- setting up a scene by hand, for tests and the pages in apps/web/dev
  addUnit(type: UnitId, owner: number, x: number, z: number): Unit {
    return addUnit(this, type, owner, x, z);
  }

  addBuilding(
    type: BuildingId,
    owner: number,
    tx: number,
    tz: number,
    done: boolean,
    rot: 0 | 1 = 0,
  ): Building {
    return addBuilding(this, type, owner, tx, tz, done, rot);
  }

  addRes(type: ResourceType, tx: number, tz: number, amt: number): Resource {
    return addRes(this, type, tx, tz, amt);
  }

  removeRes(r: Resource): void {
    removeRes(this, r);
  }

  kill(u: Unit): void {
    kill(this, u, null);
  }

  smart(
    pid: number,
    ids: readonly number[],
    x: number,
    z: number,
    tid: number | null,
    form?: FormationId,
    queue = false,
    dry = false,
    into = false,
  ): string | null {
    return smart(this, pid, ids, x, z, tid, form, queue, dry, into);
  }

  moveGroup(
    us: Unit[],
    x: number,
    z: number,
    kind: MoveKind,
    form?: FormationId,
    queue = false,
  ): void {
    moveGroup(this, us, x, z, kind, form, queue);
  }
}
