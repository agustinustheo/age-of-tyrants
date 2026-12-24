// How smooth the battle runs: counts the pictures by how long each took.

/** Milliseconds after which a gap is the page sleeping, not a slow picture. */
const ASLEEP = 1000;

export class Frames {
  /** Pictures that took i milliseconds. */
  private counts = new Uint32Array(ASLEEP);
  private n = 0;
  /** Milliseconds counted. */
  total = 0;

  clear(): void {
    this.counts.fill(0);
    this.n = 0;
    this.total = 0;
  }

  add(ms: number): void {
    if (ms > 0 && ms < ASLEEP) {
      this.counts[Math.floor(ms)]++;
      this.n++;
      this.total += ms;
    }
  }

  /** Pictures a second: on average, and in the slowest twentieth of all pictures. */
  summary(): { fps: number; fps_low: number } {
    if (!this.n) {
      return { fps: 0, fps_low: 0 };
    }
    let left = this.n * 0.05;
    let ms = ASLEEP;
    while (left > 0 && ms > 0) {
      left -= this.counts[--ms];
    }
    return {
      fps: Math.round((this.n * 1000) / this.total),
      fps_low: Math.round(1000 / (ms + 0.5)),
    };
  }
}
