// How much anyone may ask of the server.

/** A bucket of `most` tokens that fills again at `rate` a second. */
export class Bucket {
  private left: number;
  private at = Date.now();
  private readonly most: number;
  private readonly rate: number;

  constructor(most: number, rate: number) {
    this.most = most;
    this.rate = rate;
    this.left = most;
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
}

/** A bucket for each address on the internet. */
export class Buckets {
  private readonly all = new Map<string, Bucket>();
  private readonly most: number;
  private readonly rate: number;

  constructor(most: number, rate: number) {
    this.most = most;
    this.rate = rate;
  }

  of(address: string): Bucket {
    let b = this.all.get(address);
    if (!b) {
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
