import { expect, test } from 'vitest';
import { invitation, serverAt } from '../src/online/server.ts';
import { whyNot } from '../src/online/words.ts';

const page = (href: string) => new URL(href);

test('the link brings friends to where the room is', () => {
  const link = (href: string, urls: string[] = [], server: string | null = null) =>
    invitation('f7k3m', page(href), urls, server);
  expect(link('https://play.example/')).toBe('https://play.example/?join=F7K3M');
  expect(link('https://play.example/index.html')).toBe('https://play.example/?join=F7K3M');
  expect(link('https://a.example/games/tyrants/')).toBe(
    'https://a.example/games/tyrants/?join=F7K3M',
  );
  // on the host's own computer: the address on the network, or none
  expect(link('http://localhost:5173/', ['http://192.168.1.5:5173'])).toBe(
    'http://192.168.1.5:5173/?join=F7K3M',
  );
  expect(link('http://localhost:5173/')).toBeNull();
  // a page elsewhere sends friends to the server itself, where it always works
  expect(link('https://page.example/', [], 'https://play.example')).toBe(
    'https://play.example/?join=F7K3M',
  );
});

test('the address of the server when the page was built', () => {
  expect(serverAt(undefined)).toBeNull();
  expect(serverAt('')).toBeNull();
  expect(serverAt('play.example.com')).toBe('https://play.example.com');
  expect(serverAt('http://192.168.1.5:5173/')).toBe('http://192.168.1.5:5173');
  expect(serverAt('javascript:alert(1)')).toBeNull();
});

test('why it does not go on today', () => {
  expect(whyNot('today', '')).toMatch(/^Online play is full for today\. It opens again at .*\d/);
  expect(whyNot('idle', 'F7K3M')).toContain('room F7K3M');
});
