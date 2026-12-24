import { painting, sound } from '@tyrants/assets';
import { FACTIONS } from '@tyrants/sim';
import { expect, test } from 'vitest';
import { TOWN, WAR } from '../src/audio/music.ts';
import { RECORDED } from '../src/audio/recordings.ts';

test('there is a painting for the title and for every faction', () => {
  for (const name of ['title', ...Object.keys(FACTIONS)]) {
    expect(painting(name)).toMatch(/\.jpg$/);
  }
});

test('every tune and every take of a sound is there', () => {
  for (const tune of ['title', 'win', 'lose', ...TOWN, ...WAR]) {
    expect(sound(tune)).toMatch(/\.mp3$/);
  }
  for (const [name, [takes]] of Object.entries(RECORDED)) {
    for (let i = 1; i <= takes; i++) {
      expect(sound(`${name}${i}`)).toMatch(/\.mp3$/);
    }
  }
});

test('a wrong name is an error, not a silent hole', () => {
  expect(() => painting('nobody')).toThrow('no art/nobody.jpg');
});
