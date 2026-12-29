// How much anyone may ask of a server.

/** Most connections of players in a room: six seats, and some to spare for those who are coming back. */
export const PLACES = 12;
/** Most connections of people who only watch. They are counted apart, so that they never keep a player out. */
export const WATCHERS = 6;
/** Milliseconds a room waits for someone to come back when everybody has dropped out. */
export const EMPTY = 90_000;
/** Milliseconds a code is remembered after its room has closed. */
export const REMEMBER = 3_600_000;
/** Milliseconds of silence after which someone is gone, and to say why they have come. */
export const SILENCE = 13_000;
export const HELLO = 10_000;
/** Most connections at once from one address. A school or an office has one address for everybody. */
export const AT_ONCE = 100;

/** So many at once, and then so many a second. */
export type Rate = readonly [most: number, rate: number];
/** For each address: connections, rooms opened, and wrong codes. */
export const CONNECTS: Rate = [150, 2];
export const OPENINGS: Rate = [12, 1 / 20];
export const WRONG: Rate = [20, 1 / 6];
/** For each connection: messages, and bytes. */
const MESSAGES: Rate = [400, 90];
const BYTES: Rate = [4 * 1024 * 1024, 256 * 1024];
/** The same for someone who only watches. They ask for the battle, now and then for turns, and are quiet otherwise. */
const FEW_MESSAGES: Rate = [30, 1];
const FEW_BYTES: Rate = [16 * 1024, 1024];
/** Messages over the limit after which someone is sent away. */
const FLOOD = 2000;
const SMALL_FLOOD = 100;
/** Most bytes in one message. */
export const LONGEST = 64 * 1024;
const MAX_BUCKETS = 10_000;
const ENCODER = new TextEncoder();

/** Is this message longer than anyone may send? */
export const tooLong = (text: string): boolean =>
  text.length > LONGEST || (text.length * 3 > LONGEST && ENCODER.encode(text).length > LONGEST);

/** What is left in a bucket, and when that was so. */
export interface BucketState {
  left: number;
  at: number;
}

/** A bucket of `most` tokens that fills again at `rate` a second. */
export class Bucket {
  private left: number;
  private at: number;
  private readonly most: number;
  private readonly rate: number;

  constructor(most: number, rate: number, was?: BucketState) {
    this.most = most;
    this.rate = rate;
    this.left = was?.left ?? most;
    this.at = was?.at ?? Date.now();
  }

  private fill(): number {
    const now = Date.now();
    this.left = Math.min(this.most, this.left + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    return this.left;
  }

  /** False when there are not enough left. */
  take(n = 1): boolean {
    if (this.fill() < n) {
      return false;
    }
    this.left -= n;
    return true;
  }

  get empty(): boolean {
    return this.fill() < 1;
  }

  get full(): boolean {
    return this.fill() >= this.most;
  }

  /** To go on with later. */
  get state(): BucketState {
    return { left: this.left, at: this.at };
  }
}

/** A bucket for each address on the internet. */
export class Buckets {
  private readonly all = new Map<string, Bucket>();
  private readonly most: number;
  private readonly rate: number;
  private readonly maxEntries: number;

  constructor(most: number, rate: number, maxEntries = MAX_BUCKETS) {
    this.most = most;
    this.rate = rate;
    this.maxEntries = Math.max(1, maxEntries);
  }

  of(address: string): Bucket {
    let b = this.all.get(address);
    if (!b) {
      if (this.all.size >= this.maxEntries) this.all.delete(this.all.keys().next().value as string);
      b = new Bucket(this.most, this.rate);
      this.all.set(address, b);
    }
    return b;
  }

  /** Forgets those who have asked for nothing lately. */
  sweep(): void {
    for (const [address, b] of this.all) {
      if (b.full) {
        this.all.delete(address);
      }
    }
  }
}

/** What one connection may still send. */
export class Allowance {
  private readonly messages: Bucket;
  private readonly bytes: Bucket;
  private readonly flood: number;
  private dropped = 0;

  constructor(watches = false) {
    this.messages = new Bucket(...(watches ? FEW_MESSAGES : MESSAGES));
    this.bytes = new Bucket(...(watches ? FEW_BYTES : BYTES));
    this.flood = watches ? SMALL_FLOOD : FLOOD;
  }

  /** 'drop': this message is one too many. 'flood': there have been so many of those that they have to go. */
  take(length: number): 'fine' | 'drop' | 'flood' {
    if (this.messages.take() && this.bytes.take(length)) {
      return 'fine';
    }
    return ++this.dropped > this.flood ? 'flood' : 'drop';
  }
}
