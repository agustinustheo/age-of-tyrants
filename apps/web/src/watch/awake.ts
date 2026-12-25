// Keeps the screen on while a battle is watched: nobody touches it for minutes. Not every browser can.

let wanted = false;
let lock: WakeLockSentinel | null = null;
let asking = false;

/** Call it as often as you like. */
export function stayAwake(on: boolean): void {
  if (on !== wanted) {
    wanted = on;
    settle();
  }
}

function settle(): void {
  if (!wanted) {
    lock?.release().catch(() => {});
    lock = null;
    return;
  }
  if (lock || asking || document.hidden || !('wakeLock' in navigator)) {
    return;
  }
  asking = true;
  navigator.wakeLock
    .request('screen')
    .then((got) => {
      lock = got;
      // the browser takes it back when the page goes out of sight
      got.addEventListener('release', () => {
        if (lock === got) {
          lock = null;
        }
      });
    })
    .catch(() => {}) // the battery is low, for one
    .finally(() => {
      asking = false;
      if (!wanted) {
        settle();
      }
    });
}

document.addEventListener('visibilitychange', settle);
