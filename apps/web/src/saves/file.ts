// Saved battles as files, for browsers that clear their storage and for another computer.
import { isRecord, parseJson } from '@tyrants/net';
import type { SaveInfo } from './record.ts';
import { SaveError } from './record.ts';

const GAME = 'Age of Tyrants';
/** Raise this when an older version of the game could not read the file. */
const FILE_FORMAT = 1;
/** Bytes. The largest battles are a fraction of this. */
const LARGEST = 12e6;

export const fileName = (name: string): string => {
  const plain = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `age-of-tyrants-${plain || 'battle'}.json`;
};

/** `text` is the battle as it is stored. One that is damaged goes into the file as it is. */
export function fileText(info: Pick<SaveInfo, 'name' | 'when' | 'version'>, text: string): string {
  if (!isRecord(parseJson(text))) {
    return text;
  }
  const { name, when, version } = info;
  const head = JSON.stringify({ game: GAME, file: FILE_FORMAT, name, when, version });
  return `${head.slice(0, -1)},"battle":${text}}`;
}

/** The battle in a file, still unchecked, with the name and date it had. */
export function readFile(content: string): { text: string; name: string; when: number } {
  const v = parseJson(content);
  if (!isRecord(v)) {
    throw new SaveError('foreign');
  }
  if (v.game !== GAME) {
    // the battle alone, as older versions of the game kept it
    if (isRecord(v.cfg) && Array.isArray(v.units)) {
      return { text: content, name: '', when: Number(v.when) || 0 };
    }
    throw new SaveError('foreign');
  }
  if (Number(v.file) > FILE_FORMAT) {
    throw new SaveError('newer');
  }
  return {
    text: JSON.stringify(v.battle) ?? '',
    name: typeof v.name === 'string' ? v.name : '',
    when: Number(v.when) || 0,
  };
}

export function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

let picker: HTMLInputElement | null = null;
/** Lets the player choose a file. Must be called from a click. Never answers when they change their mind. */
export function chooseFile(): Promise<string> {
  const input = (picker = document.createElement('input')); // kept, or some browsers forget it while it is open
  input.type = 'file';
  input.accept = '.json,application/json';
  return new Promise((resolve, reject) => {
    input.onchange = () => {
      const file = input.files?.[0];
      if (picker !== input || !file) {
        return;
      }
      picker = null;
      if (file.size > LARGEST) {
        reject(new SaveError('large'));
      } else {
        file.text().then(resolve, (e: unknown) => reject(new SaveError('foreign', e)));
      }
    };
    input.click();
  });
}
