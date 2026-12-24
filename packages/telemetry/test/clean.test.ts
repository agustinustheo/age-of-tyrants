import { expect, test } from 'vitest';
import { cleanFile, cleanText, toError } from '../src/clean.ts';

test('room codes and addresses leave an error text', () => {
  expect(cleanText('Cannot open wss://10.0.0.7:5173/play?room=k7mpq&x=1')).toBe(
    'Cannot open /play?room=…&x=1',
  );
  expect(cleanText('at https://play.example.org/?join=k7mpq')).toBe('at /?join=…');
});

test('text that could not be read is not quoted', () => {
  let message = '';
  try {
    JSON.parse('meet me at the river');
  } catch (e) {
    message = (e as Error).message;
  }
  expect(message).toContain('meet me');
  expect(cleanText(message)).not.toContain('meet');
  expect(cleanText('Unexpected token \'h\', "hello Ann" is not valid JSON')).not.toContain('Ann');
  expect(cleanText('Failed to parse JSON, "hello Ann"')).not.toContain('Ann');
});

test('other texts stay as they are, up to a length', () => {
  const plain = 'Cannot read properties of undefined (reading "x")';
  expect(cleanText(plain)).toBe(plain);
  expect(cleanText('a'.repeat(5000)).length).toBe(600);
});

test('a stack frame loses the server and the folders of the owner', () => {
  expect(cleanFile('http://192.168.1.20:5173/some/path/assets/main-abc.js?v=1')).toBe(
    'app:///assets/main-abc.js',
  );
  expect(cleanFile('/Users/ann/games/tyrants/apps/server/dist/main.js')).toBe(
    'app:///apps/server/dist/main.js',
  );
  expect(cleanFile('/home/ann/main.js')).toBe('app:///main.js');
});

test('whatever is thrown becomes an error without its contents', () => {
  const e = new Error('x');
  expect(toError(e)).toBe(e);
  expect(toError('text').message).toBe('text');
  expect(toError({ message: 'from a browser' }).message).toBe('from a browser');
  expect(toError({ name: 'Ann' }).message).not.toContain('Ann');
  expect(toError(undefined).message).toContain('undefined');
});
