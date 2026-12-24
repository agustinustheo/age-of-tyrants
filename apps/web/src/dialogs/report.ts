// Reporting a bug: the player writes what went wrong, sees everything that goes along, and sends it. When it cannot be
// sent, they can copy or download it.
import type { Notes } from '@tyrants/telemetry';
import type { Game } from '../game/game.ts';
import { $, esc, find } from '../page/dom.ts';
import { writeSharing } from '../page/storage.ts';
import { btn } from '../screens/parts.ts';
import { notesOf } from '../telemetry/notes.ts';
import { photograph } from '../telemetry/picture.ts';
import { telemetry } from '../telemetry/telemetry.ts';
import { trouble } from '../telemetry/trouble.ts';

interface Draft {
  notes: Notes;
  /** A JPEG as a data: address, and the battle as JSON. null when there is none. */
  picture: string | null;
  save: string | null;
  withPicture: boolean;
  withSave: boolean;
  /** The error it is about, when it was opened from the box after one. */
  about?: string;
}

let draft: Draft | null = null;
/** What the player has typed. It outlives the box, so that closing it by accident loses nothing. */
let text = '';
/** Counts the boxes, so that a slow answer does not write into a later one. */
let turn = 0;

const LABEL: Record<string, string> = { ai: 'Computer', tick: 'Game tick', pixels: 'Pixel ratio' };
const label = (key: string): string => LABEL[key] ?? key[0].toUpperCase() + key.slice(1);

/** The facts of a report as the player sees them. Everything that is sent is in here. */
export function listFacts({ tags, battle, device }: Notes): [string, string][] {
  return [
    ['Version', __RELEASE__],
    ...Object.entries({ ...tags, ...battle, ...device }).map(([k, v]): [string, string] => [
      label(k),
      typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v),
    ]),
    ['Browser', navigator.userAgent],
    ['Last steps', telemetry.lastSteps.join(', ')],
  ];
}

export function openReport(g: Game): void {
  const about = g.dialog === 'trouble' ? (trouble?.id ?? undefined) : undefined;
  draft = {
    notes: notesOf(g),
    picture: photograph(g),
    save: battleOf(g),
    withPicture: true,
    withSave: true,
    about,
  };
  turn++;
  g.shut();
  if (g.dialog) {
    return; // the end of a battle stays until the player chooses
  }
  g.openDialog('report');
  find('.report textarea')?.focus({ preventScroll: true });
}

/** The battle without the names of the people in it. */
function battleOf(g: Game): string | null {
  try {
    const s = g.w?.save();
    if (!s) {
      return null;
    }
    const players = s.cfg.players.map((p, i) => (p.ai ? p : { ...p, name: `Player ${i + 1}` }));
    return JSON.stringify({ ...s, cfg: { ...s.cfg, players } });
  } catch {
    return null;
  }
}

export function reportDialog(): string {
  if (!draft) {
    return '';
  }
  const { notes, picture, save, withPicture, withSave } = draft;
  const send = telemetry.canSend;
  const facts = listFacts(notes)
    .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
    .join('');
  return `<div class="report"><h2>Report a bug</h2><label class="ask">What went wrong?<textarea maxlength="3000" placeholder="What did you do, and what happened?">${esc(text)}</textarea></label>${
    picture
      ? `${tick('picture', 'Add this picture of the battlefield', withPicture)}<img alt="The battlefield" src="${picture}"${withPicture ? '' : ' hidden'}>`
      : ''
  }${save ? tick('save', `Add this battle, so that we can open it (${Math.ceil(save.length / 1024)} KB)`, withSave) : ''}<details><summary>Show everything that is sent</summary><dl>${facts}</dl></details><p class="hint">Your name, the chat and room codes are left out. Leave them out of your text too.</p><p role="status">${send ? '' : CANNOT}</p><div class="row">${send ? btn('sendReport', 'Send', 'go') : ''}<span class="row by-hand"${send ? ' hidden' : ''}>${btn('copyReport', 'Copy the text')}${btn('downloadReport', 'Download all of it')}</span>${btn('shut', 'Close')}</div>${sharingChoice()}</div>`;
}

const CANNOT =
  'This copy of the game cannot send reports. Copy or download it, and give it to whoever runs the game.';
const FAILED =
  'The report could not be sent. Try again, or copy or download it and send it another way.';

const tick = (id: string, name: string, on: boolean): string =>
  `<label class="tick"><input type="checkbox" data-r="${id}"${on ? ' checked' : ''}>${name}</label>`;

/** The switch for errors and statistics. A game that sends nothing has none. */
export const sharingChoice = (): string =>
  telemetry.connected
    ? `<label>Share errors and play statistics <select data-share="1"><option value="1">On</option><option value=""${telemetry.sharing ? '' : ' selected'}>Off</option></select></label><p class="hint">Sends errors, which battles are played and how smoothly they run. Never your name, the chat or what you type.</p>`
    : '';

/** Something in the box has been typed or chosen. */
export function changeReport(el: EventTarget | null): void {
  if (el instanceof HTMLTextAreaElement) {
    text = el.value;
  } else if (el instanceof HTMLSelectElement && el.dataset.share) {
    writeSharing(!!el.value);
    telemetry.share(!!el.value);
  } else if (el instanceof HTMLInputElement && draft) {
    if (el.dataset.r === 'picture') {
      draft.withPicture = el.checked;
      $('.report img').hidden = !el.checked;
    } else if (el.dataset.r === 'save') {
      draft.withSave = el.checked;
    }
  }
}

const say = (what: string): void => {
  $('.report [role=status]').textContent = what;
};

/** Is there something to send? */
function written(): boolean {
  if (text.trim()) {
    return true;
  }
  say('Write a few words about what went wrong first.');
  $('.report textarea').focus();
  return false;
}

export function sendReport(): void {
  if (!draft || !written()) {
    return;
  }
  const { notes, picture, save, withPicture, withSave, about } = draft;
  const mine = turn;
  const button = $<HTMLButtonElement>('.report [data-a=sendReport]');
  button.disabled = true;
  say('Sending…');
  void telemetry
    .send({
      text: text.trim(),
      notes,
      about,
      picture: picture && withPicture ? bytesOf(picture) : undefined,
      save: save && withSave ? save : undefined,
    })
    .then((ok) => {
      if (ok) {
        text = '';
      }
      const box = find('.report');
      if (mine !== turn || !box) {
        return;
      }
      if (ok) {
        box.innerHTML = `<h2>Thank you</h2><p>Your report has arrived.</p><div class="row">${btn('shut', 'Close', 'go')}</div>`;
        $('button', box).focus();
      } else {
        button.disabled = false;
        say(FAILED);
        $('.report .by-hand').hidden = false;
      }
    });
}

const bytesOf = (url: string): Uint8Array =>
  Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));

const asText = (d: Draft): string =>
  `${text.trim()}\n\n${listFacts(d.notes)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n')}\n`;

export function copyReport(): void {
  if (!draft || !written()) {
    return;
  }
  const what = asText(draft);
  const done = () => say('Copied.');
  const failed = () => say('This browser did not copy it. Download it instead.');
  // browsers have no clipboard on plain http addresses
  if (navigator.clipboard as Clipboard | undefined) {
    navigator.clipboard.writeText(what).then(done, failed);
    return;
  }
  const area = document.createElement('textarea');
  area.value = what;
  $('.report').append(area);
  area.select();
  (document.execCommand('copy') ? done : failed)();
  area.remove();
}

/** One file with the text, the facts and what was ticked. */
export function downloadReport(): void {
  if (!draft || !written()) {
    return;
  }
  const { notes, picture, save, withPicture, withSave } = draft;
  const all = {
    text: text.trim(),
    facts: Object.fromEntries(listFacts(notes)),
    picture: withPicture ? picture : null,
    battle: save && withSave ? JSON.parse(save) : null,
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(all)], { type: 'application/json' }));
  a.download = 'age-of-tyrants-report.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  say('Downloaded.');
}
