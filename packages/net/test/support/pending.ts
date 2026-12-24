// Packing a state takes as long as the computer needs. The tests wait for it between two simulated steps.

const pending = new Set<Promise<unknown>>();
/** Waits for states that are being packed or unpacked, so that they are always ready on the same simulated step. */
export const settle = async (): Promise<void> => {
  while (pending.size) {
    await Promise.allSettled(pending);
  }
};
export const track = <T>(p: Promise<T>): Promise<T> => {
  pending.add(p);
  p.finally(() => pending.delete(p)).catch(() => {});
  return p;
};
