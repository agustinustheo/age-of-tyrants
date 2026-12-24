// What the buttons for playing with friends do. A button names its action in data-n.
import { newCode } from '@tyrants/net';
import { play } from '../audio/play.ts';
import type { Game } from '../game/game.ts';
import { $ } from '../page/dom.ts';
import { newSeed, readSeat } from '../page/storage.ts';
import type { Friends } from './friends.ts';

type Does = (g: Game, f: Friends, data: DOMStringMap) => unknown;

const ACTIONS = {
  friends: (_g, f) => f.find(),
  retry: (_g, f) => f.find(f.note),
  title: (g) => g.go({ at: 'title' }),
  host: (g, f) => {
    g.options.seed = newSeed();
    return f.enter(newCode(), { host: true });
  },
  join: (_g, f, data) => f.enter(data.code ?? ''),
  out: (_g, f) => {
    f.leave();
    f.find();
  },
  computer: (_g, f) => f.match?.computer(),
  kick: (_g, f, data) => f.match?.remove(Number(data.i)),
  march: (_g, f) => {
    $('#menu [data-n=march]').textContent = 'Drawing the armies…';
    setTimeout(() => f.match?.start(), 40);
  },
  ready: (_g, { match: m }) => {
    m?.me({ ready: !m.lob?.seats.find((s) => s.g === m.tag)?.r });
  },
  copy: copyAddress,
  /** To the battle this browser was in. */
  back: (_g, f) => {
    const s = readSeat();
    return s && f.enter(s.code, { key: s.key });
  },
} satisfies Record<string, Does>;
export type FriendAction = keyof typeof ACTIONS;

export function actWithFriends(g: Game, data: DOMStringMap): void {
  const name = data.n;
  if (name && name in ACTIONS) {
    play('click');
    (ACTIONS[name as FriendAction] as Does)(g, g.friends, data);
  }
}

function copyAddress(): void {
  const from = $('#menu .opts u');
  const button = $('#menu [data-n=copy]');
  const done = () => {
    button.textContent = 'Copied';
  };
  // browsers have no clipboard on plain http addresses, which is what friends on the same network open
  if (navigator.clipboard as Clipboard | undefined) {
    navigator.clipboard.writeText(from.textContent ?? '').then(done, () => {});
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(from);
  const s = getSelection();
  s?.removeAllRanges();
  s?.addRange(range);
  if (document.execCommand('copy')) {
    done();
  }
  s?.removeAllRanges();
}
