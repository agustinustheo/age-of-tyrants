// Where saved battles are kept: a database, or whatever this browser allows instead. A shelf only keeps texts. What to
// keep and what to replace is decided in saves.ts.
import { parseJson } from '@tyrants/net';
import { savesFailed } from '../telemetry/saves.ts';
import type { SaveInfo } from './record.ts';
import { SaveError } from './record.ts';

export interface Shelf {
  /** database: plenty of room. small: a few battles fit. memory: gone when the page closes. */
  readonly kind: 'database' | 'small' | 'memory';
  list(): Promise<SaveInfo[]>;
  read(id: string): Promise<string | null>;
  /** Puts one save in, or only changes what is known about it, and takes others out: all of it or, on an error, nothing. */
  put(info: SaveInfo, data: string | null, drop?: readonly string[]): Promise<void>;
  drop(ids: readonly string[]): Promise<void>;
}

/** The best shelf this browser has. */
export async function openShelf(): Promise<Shelf> {
  try {
    const shelf = new Database();
    await shelf.list();
    return shelf;
  } catch (e) {
    savesFailed(e);
  }
  return smallShelf() ?? new Memory();
}

// ---- the database
const NAME = 'tyrants';
/** What the lists show, and the battles themselves, by id. */
const INFO = 'info';
const DATA = 'data';
/** A browser that has not answered by now never will. */
const PATIENCE = 8000;

const failed = (e: unknown): SaveError =>
  new SaveError(e instanceof Error && e.name === 'QuotaExceededError' ? 'full' : 'blocked', e);

export class Database implements Shelf {
  readonly kind = 'database';
  private db: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    return (this.db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(NAME, 1);
      let late = false;
      const timer = setTimeout(() => {
        late = true;
        reject(new Error('The database does not open'));
      }, PATIENCE);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(INFO, { keyPath: 'id' });
        r.result.createObjectStore(DATA);
      };
      r.onerror = () => {
        clearTimeout(timer);
        reject(r.error);
      };
      r.onsuccess = () => {
        clearTimeout(timer);
        const db = r.result;
        if (late) {
          db.close();
          return;
        }
        // another page brings a newer version of the game, or the browser drops the connection: open it again next time
        db.onversionchange = () => {
          db.close();
          this.db = null;
        };
        db.onclose = () => {
          this.db = null;
        };
        resolve(db);
      };
    }).catch((e: unknown) => {
      this.db = null;
      throw e;
    }));
  }

  private async once<T>(mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T>) {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const t = db.transaction([INFO, DATA], mode, { durability: 'strict' });
      const timer = setTimeout(() => {
        reject(new Error('The database does not answer'));
        t.abort();
      }, PATIENCE);
      const last = work(t);
      t.oncomplete = () => {
        clearTimeout(timer);
        resolve(last.result);
      };
      t.onabort = () => {
        clearTimeout(timer);
        reject(t.error ?? new Error('The database stopped'));
      };
    });
  }

  private async run<T>(mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T>) {
    try {
      return await this.once(mode, work);
    } catch (e) {
      // phones drop the connection of a page in the background, and only say so on the next use
      if (e instanceof Error && (e.name === 'InvalidStateError' || e.name === 'UnknownError')) {
        this.db = null;
        try {
          return await this.once(mode, work);
        } catch (again) {
          throw failed(again);
        }
      }
      throw failed(e);
    }
  }

  list(): Promise<SaveInfo[]> {
    return this.run('readonly', (t) => t.objectStore(INFO).getAll() as IDBRequest<SaveInfo[]>);
  }

  async read(id: string): Promise<string | null> {
    const v = await this.run<unknown>('readonly', (t) => t.objectStore(DATA).get(id));
    return typeof v === 'string' ? v : null;
  }

  async put(info: SaveInfo, data: string | null, drop: readonly string[] = []): Promise<void> {
    await this.run('readwrite', (t) => {
      take(t, drop);
      if (data !== null) {
        t.objectStore(DATA).put(data, info.id);
      }
      return t.objectStore(INFO).put(info);
    });
  }

  async drop(ids: readonly string[]): Promise<void> {
    if (ids.length) {
      await this.run('readwrite', (t) => {
        take(t, ids);
        return t.objectStore(INFO).count();
      });
    }
  }
}

function take(t: IDBTransaction, ids: readonly string[]): void {
  for (const id of ids) {
    t.objectStore(INFO).delete(id);
    t.objectStore(DATA).delete(id);
  }
}

// ---- without a database
/** One item for each save: what is known about it on the first line, then the battle. */
const PREFIX = 'tyrants.battle.';

/** localStorage, or null when it does not work either. */
function smallShelf(): Shelf | null {
  try {
    const test = `${PREFIX}test`;
    localStorage.setItem(test, '1');
    localStorage.removeItem(test);
    return new Small(localStorage);
  } catch {
    return null;
  }
}

export class Small implements Shelf {
  readonly kind = 'small';
  private readonly store: Storage;
  constructor(store: Storage) {
    this.store = store;
  }

  private item(id: string): [info: string, data: string] | null {
    const text = this.store.getItem(PREFIX + id);
    const end = text?.indexOf('\n') ?? -1;
    return text && end > 0 ? [text.slice(0, end), text.slice(end + 1)] : null;
  }

  async list(): Promise<SaveInfo[]> {
    const keys = Array.from({ length: this.store.length }, (_, i) => this.store.key(i) ?? '');
    return keys
      .filter((k) => k.startsWith(PREFIX))
      .flatMap((k) => {
        const info = parseJson(this.item(k.slice(PREFIX.length))?.[0] ?? '');
        return info ? [info as SaveInfo] : [];
      });
  }

  async read(id: string): Promise<string | null> {
    return this.item(id)?.[1] ?? null;
  }

  async put(info: SaveInfo, data: string | null, drop: readonly string[] = []): Promise<void> {
    const text = data ?? this.item(info.id)?.[1];
    if (text === undefined) {
      throw new SaveError('gone');
    }
    try {
      this.store.setItem(PREFIX + info.id, `${JSON.stringify(info)}\n${text}`);
    } catch (e) {
      throw failed(e);
    }
    await this.drop(drop);
  }

  async drop(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.store.removeItem(PREFIX + id);
    }
  }
}

export class Memory implements Shelf {
  readonly kind = 'memory';
  private readonly kept = new Map<string, { info: SaveInfo; data: string }>();

  async list(): Promise<SaveInfo[]> {
    return [...this.kept.values()].map((s) => s.info);
  }

  async read(id: string): Promise<string | null> {
    return this.kept.get(id)?.data ?? null;
  }

  async put(info: SaveInfo, data: string | null, drop: readonly string[] = []): Promise<void> {
    const text = data ?? this.kept.get(info.id)?.data;
    if (text === undefined) {
      throw new SaveError('gone');
    }
    this.kept.set(info.id, { info, data: text });
    await this.drop(drop);
  }

  async drop(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.kept.delete(id);
    }
  }
}
