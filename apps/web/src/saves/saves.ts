// All saved battles of this browser: what is kept, what replaces what, and the move of battles from older versions.
// It knows nothing about the page. How the player saves and loads is in saving.ts.
import { clean, parseJson, squeeze, unsqueeze } from '@tyrants/net';
import type { SaveFault } from '@tyrants/sim';
import { readSave, SAVE_FORMAT, World } from '@tyrants/sim';
import type { Note } from '../page/storage.ts';
import { GAME_VERSION } from '../page/version.ts';
import { savesFailed } from '../telemetry/saves.ts';
import type { About, SaveInfo, StoredBattle, Trouble } from './record.ts';
import { describe, freshName, newId, SaveError, troubleOf } from './record.ts';
import type { Shelf } from './shelf.ts';
import { openShelf, Small } from './shelf.ts';

/** Autosaves kept of one battle. */
export const AUTOSAVES = 3;
/** Seconds of play from one of them to the next. In between, the newest is brought up to date. */
export const APART = 180;
export const LONGEST_NAME = 40;

/** A running battle at one moment. */
export interface Snapshot {
  battle: string;
  /** A StoredBattle as JSON. */
  text: string;
  about: About;
  picture: string;
}

/** A battle that has been read and can go on. */
export interface Opened {
  info: SaveInfo;
  world: World;
  cam: unknown;
  /** What a watched battle has kept of its show. */
  show?: unknown;
}

export class Saves {
  /** Newest first. */
  list: SaveInfo[] = [];
  /** The list is complete. */
  ready = false;
  /** Where they are kept. */
  keeping: Shelf['kind'] = 'database';
  /** Why a battle of an older version is still waiting to be moved here. */
  waiting: Trouble | null = null;
  /** The page draws the list again. */
  onChange: () => void = () => {};
  private shelf: Shelf = NOWHERE;
  /** Everything happens one after the other. */
  private line: Promise<unknown> = Promise.resolve();
  /** The autosave that the running battle writes to. */
  private slot: SaveInfo | null = null;
  /** The last text put into the leaving note. */
  private left = '';
  private readonly notes: { old: Note; leaving: Note };
  private readonly draw: (w: World) => string;

  /** `draw` makes the picture of a battle that is not on the screen. */
  constructor(notes: { old: Note; leaving: Note }, draw: (w: World) => string) {
    this.notes = notes;
    this.draw = draw;
  }

  /** Finds the saves of this browser, and moves in what older versions and a closed page have left. */
  open(from: () => Promise<Shelf> = openShelf, small: Storage | null = smallStorage()) {
    return this.next(async () => {
      this.shelf = await from();
      this.keeping = this.shelf.kind;
      await this.refill();
      if (small && this.shelf.kind === 'database') {
        await this.moveSmall(new Small(small));
      }
      await this.moveNote(this.notes.old, 'hand');
      await this.moveNote(this.notes.leaving, 'auto');
    }).finally(() => {
      this.ready = true;
      this.onChange();
    });
  }

  /** The battle to carry on with: the newest that opens. */
  get latest(): SaveInfo | null {
    return this.list.find((s) => s.about && !s.fault) ?? null;
  }

  // ---- saving
  /** Saves what the player asks to keep. */
  byHand(now: Snapshot, name: string): Promise<SaveInfo> {
    const info = this.newInfo('hand', now.battle, now.about, now.picture);
    return this.next(async () => {
      info.name = clean(name, LONGEST_NAME) || freshName(now.about, this.list);
      await this.write(info, now.text);
      return info;
    });
  }

  /**
   * Saves without being asked. Each battle has a few of these, and only they replace each other. `apart` always begins
   * another one, so that nothing older is written over.
   */
  auto(now: Snapshot, apart = false): Promise<void> {
    const info = this.autoInfo(now, apart);
    return this.next(() => this.writeAuto(info, now.text));
  }

  /** The same for a page that may be closing. The note is written at once, and stays if the rest does not finish. */
  async leaving(now: Snapshot): Promise<void> {
    const info = this.autoInfo(now, false);
    const note = `${JSON.stringify({ ...info, picture: '' })}\n${now.text}`;
    this.left = note;
    this.notes.leaving.write(note);
    await this.next(() => this.writeAuto(info, now.text));
    if (this.left === note) {
      this.notes.leaving.write(null);
    }
  }

  /** The battle is over: its autosaves go. What the player saved stays. */
  finish(battle: string): Promise<void> {
    this.slot = null;
    this.left = '';
    this.notes.leaving.write(null);
    return this.next(async () => {
      const over = this.list.filter((s) => s.battle === battle && s.kind === 'auto');
      await this.shelf.drop(over.map((s) => s.id));
      await this.refill();
    });
  }

  // ---- what the player does with them
  /** An autosave with a name is one the player wants to keep. */
  rename(id: string, name: string): Promise<void> {
    return this.next(async () => {
      const info = this.find(id);
      const kept = clean(name, LONGEST_NAME);
      if (!kept) {
        return;
      }
      if (this.slot?.id === id) {
        this.slot = null;
      }
      await this.shelf.put({ ...info, name: kept, kind: 'hand' }, null);
      await this.refill();
    });
  }

  remove(id: string): Promise<void> {
    return this.next(async () => {
      if (this.slot?.id === id) {
        this.slot = null;
      }
      await this.shelf.drop([id]);
      await this.refill();
    });
  }

  /** Reads one and makes sure that it opens. */
  load(id: string): Promise<Opened> {
    return this.next(async () => {
      const info = this.find(id);
      const text = await this.textOf(id);
      if (text === null) {
        await this.shelf.drop([id]);
        await this.refill();
        throw new SaveError('gone');
      }
      try {
        const opened = { info, ...openBattle(text) };
        if (info.fault) {
          await this.mark(info, undefined);
        }
        return opened;
      } catch (e) {
        const why = troubleOf(e);
        if (why === 'damaged' || why === 'newer') {
          await this.mark(info, why);
        }
        throw e;
      }
    });
  }

  /** The battle as text, for a file. */
  text(id: string): Promise<string> {
    return this.next(async () => {
      const text = await this.textOf(id);
      if (text === null) {
        throw new SaveError('gone');
      }
      return text;
    });
  }

  /** Puts in a battle that came from a file. Its name and date are only believed when they make sense. */
  bring(text: string, name: string, when: number): Promise<SaveInfo> {
    return this.next(async () => {
      const { world } = openBattle(text);
      const info = this.newInfo('hand', newId(), describe(world), this.draw(world));
      const wanted = clean(name, LONGEST_NAME);
      const taken = this.list.some((s) => s.name === wanted);
      info.name = wanted && !taken ? wanted : freshName(info.about, this.list);
      info.when = when > 0 && when < info.when ? when : info.when;
      await this.write(info, text);
      return info;
    });
  }

  /** Looks again: another page may have saved meanwhile. */
  refresh(): Promise<void> {
    return this.next(() => this.refill());
  }

  // ---- inside
  private next<T>(f: () => Promise<T>): Promise<T> {
    const done = this.line.then(f);
    this.line = done.catch(() => {});
    return done;
  }

  private async refill(): Promise<void> {
    const all = await this.shelf.list();
    this.list = all.toSorted((a, b) => b.when - a.when);
    if (this.ready) {
      this.onChange();
    }
  }

  private find(id: string): SaveInfo {
    const info = this.list.find((s) => s.id === id);
    if (!info) {
      throw new SaveError('gone');
    }
    return info;
  }

  private newInfo(
    kind: SaveInfo['kind'],
    battle: string,
    about: About | null,
    picture: string,
  ): SaveInfo {
    return {
      id: newId(),
      battle,
      kind,
      name: '',
      when: Date.now(),
      since: about?.time ?? 0,
      version: GAME_VERSION,
      format: SAVE_FORMAT,
      about,
      picture,
    };
  }

  private autoInfo(now: Snapshot, apart: boolean): SaveInfo {
    const info = this.newInfo('auto', now.battle, now.about, now.picture);
    const last =
      this.slot?.battle === now.battle
        ? this.slot
        : this.list.find((s) => s.battle === now.battle && s.kind === 'auto');
    const { time } = now.about;
    if (last && !apart && (last.about?.time ?? 0) <= time && time - last.since < APART) {
      info.id = last.id;
      info.since = last.since;
    }
    this.slot = info;
    return info;
  }

  private async writeAuto(info: SaveInfo, text: string): Promise<void> {
    const others = this.list.filter(
      (s) => s.battle === info.battle && s.kind === 'auto' && s.id !== info.id,
    );
    await this.write(
      info,
      text,
      others.slice(AUTOSAVES - 1).map((s) => s.id),
    );
  }

  private async write(info: SaveInfo, text: string, drop: readonly string[] = []): Promise<void> {
    await this.shelf.put(info, await pack(text), drop);
    await this.refill();
  }

  /** Remembers what is wrong with a save. When there is no room for that, at least until the page closes. */
  private async mark(info: SaveInfo, fault: SaveFault | undefined): Promise<void> {
    try {
      await this.shelf.put({ ...info, fault }, null);
      await this.refill();
    } catch (e) {
      savesFailed(e);
      this.list = this.list.map((s) => (s.id === info.id ? { ...s, fault } : s));
      this.onChange();
    }
  }

  private async textOf(id: string): Promise<string | null> {
    const data = await this.shelf.read(id);
    if (data === null) {
      return null;
    }
    try {
      return await unpack(data);
    } catch {
      return ''; // not a battle: it opens as a damaged one
    }
  }

  // ---- moving in
  /** Battles from a visit on which the database did not work. */
  private async moveSmall(small: Small): Promise<void> {
    for (const info of await small.list()) {
      const data = await small.read(info.id);
      try {
        if (data !== null) {
          await this.shelf.put(info, data);
          if ((await this.shelf.read(info.id)) === data) {
            await small.drop([info.id]);
          }
        }
      } catch (e) {
        savesFailed(e);
        this.waiting = troubleOf(e);
      }
    }
    await this.refill();
  }

  /**
   * Moves a battle out of localStorage. The note goes only after the copy has been read back and is the same. One that
   * does not open moves too: the player sees it in the list, and decides.
   */
  private async moveNote(note: Note, kind: SaveInfo['kind']): Promise<void> {
    const kept = note.read();
    if (!kept) {
      return;
    }
    try {
      const head = kind === 'auto' ? kept.indexOf('\n') : -1;
      const text = kept.slice(head + 1);
      const known = head > 0 ? (parseJson(kept.slice(0, head)) as SaveInfo | undefined) : undefined;
      const twin = known && this.list.find((s) => s.id === known.id);
      if (twin && twin.when >= known.when) {
        note.write(null); // the page did finish saving
        return;
      }
      const info = known ?? { ...this.oldInfo(kind), id: `old${hash(kept)}` };
      let when: unknown;
      try {
        const { world, stored } = openBattle(text);
        info.about = describe(world);
        info.picture = twin?.picture || this.draw(world);
        when = stored.when;
      } catch (e) {
        savesFailed(e);
        const why = troubleOf(e);
        info.fault = why === 'newer' ? why : 'damaged';
      }
      if (!known) {
        info.when = typeof when === 'number' && when > 0 ? when : info.when;
        info.name = freshName(info.about, this.list);
      }
      await this.write(info, text);
      if ((await this.textOf(info.id)) === text) {
        note.write(null);
      }
    } catch (e) {
      savesFailed(e);
      this.waiting = troubleOf(e);
    }
  }

  private readonly oldInfo = (kind: SaveInfo['kind']): SaveInfo => ({
    ...this.newInfo(kind, newId(), null, ''),
    version: '',
  });
}

/** Before the saves are open there is nowhere to put them. */
const NOWHERE: Shelf = {
  kind: 'memory',
  list: async () => [],
  read: async () => null,
  put: () => Promise.reject(new SaveError('blocked')),
  drop: async () => {},
};

function smallStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Checks a battle and sets it up. */
export function openBattle(
  text: string,
): Pick<Opened, 'world' | 'cam' | 'show'> & { stored: StoredBattle } {
  const save = readSave(parseJson(text));
  if (typeof save === 'string') {
    throw new SaveError(save);
  }
  try {
    const stored: StoredBattle = save;
    return { world: new World(save.cfg, save), cam: stored.cam, show: stored.show, stored };
  } catch (e) {
    throw new SaveError('damaged', e);
  }
}

/** Old browsers cannot squeeze, so a text may also be kept as it is. No squeezed text begins with a brace. */
const pack = async (text: string): Promise<string> =>
  typeof CompressionStream === 'undefined' || !text.startsWith('{') ? `{${text}` : squeeze(text);
const unpack = async (data: string): Promise<string> =>
  data.startsWith('{') ? data.slice(1) : unsqueeze(data);

/** Tells two old battles apart, so that two pages that move the same one make one save of it. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return `${(h >>> 0).toString(36)}${text.length.toString(36)}`;
}
