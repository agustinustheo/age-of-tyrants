// Packing a state takes as long as the computer needs. The tests wait for it between two simulated steps.

const pending = new Set<Promise<unknown>>();
/** Waits for states that are being packed or unpacked, so that they are always ready on the same simulated step. */
export const settle = async (): Promise<void> => {
  while (pending.size) {
    await Promise.all(pending);
  }
};
export const track = <T>(p: Promise<T>): Promise<T> => {
  pending.add(p);
  void p.finally(() => pending.delete(p));
  return p;
};
