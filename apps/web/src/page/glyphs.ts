// Small drawn symbols for commands, technologies and resources. 24-unit grid.
// "f:" paths are filled, "s:" paths are stroked, "d:" paths are filled with ink.
const P = {
  // resources
  food: [
    'f:M4 14c0-5 5-9 10-8 5 1 7 5 5 9-2 3-6 4-9 3l-4 4-3-1-1-3 3-1c-1-1-1-2-1-3z',
    's:M10 10c1-1 3-2 5-1',
  ],
  wood: ['f:M3 13l13-7 5 3v4L8 20l-5-3z', 's:M3 13l5 3v4M8 16l13-7'],
  gold: ['f:M4 16l4-7h8l4 7-3 4H7z', 's:M8 9l3 6h2l3-6M4 16h16'],
  stone: ['f:M3 17l3-8 6-4 6 3 3 7-3 5H6z', 's:M6 9l5 4 7-5M11 13l-1 7'],
  pop: ['f:M12 3a4 4 0 110 8 4 4 0 010-8zM4 21c0-6 4-8 8-8s8 2 8 8z'],
  // orders
  attack: [
    'f:M4 3l3 0 9 10-3 3L4 6zM20 3l-3 0-4 4 3 3 4-4z',
    's:M6 14l5 5M5 20l4-4M18 14l-5 5M19 20l-4-4',
  ],
  patrol: ['s:M4 9c2-5 12-6 16 0M20 15c-2 5-12 6-16 0', 'f:M21 4v6h-6zM3 20v-6h6z'],
  stop: ['f:M8 3h8l5 5v8l-5 5H8l-5-5V8z', 's:M8 12h8'],
  trash: [
    'f:M12 3c5 0 8 3 8 7 0 3-1 4-3 5v4H7v-4c-2-1-3-2-3-5 0-4 3-7 8-7z',
    'd:M9 8a2 2 0 110 4 2 2 0 010-4zM15 8a2 2 0 110 4 2 2 0 010-4zM11 14h2v2h-2z',
  ],
  garrison: ['f:M4 21V9l3 0V6h3v3h4V6h3v3h3v12h-5v-6h-6v6z'],
  eject: ['f:M3 21V10h3V7h3v3h3v11z', 's:M14 14h7M18 10l4 4-4 4'],
  bell: ['f:M12 3c4 0 6 3 6 7v5l2 3H4l2-3v-5c0-4 2-7 6-7z', 's:M10 21h4'],
  horn: ['f:M14 3l8 7c-2 8-9 12-19 10l-1-3c6 0 10-3 12-14z', 's:M13 3l9 8'],
  back: ['s:M19 12H6M11 6l-6 6 6 6'],
  eco: ['f:M3 11l9-8 9 8h-3v10H6V11z', 'd:M10 14h4v7h-4z'],
  mil: ['f:M3 21V6h3v2h2V6h2v2h4V6h2v2h2V6h3v15z', 'd:M10 15h4v6h-4z'],
  repair: ['f:M4 7l5-4 7 4-2 3-3-1-9 12-2-2 9-11z', 's:M14 12l6 7'],
  again: [
    's:M5 10c1-4 5-6 9-5 2 .5 3 1.500 4 3M19 14c-1 4-5 6-9 5-2-.5-3-1.500-4-3',
    'f:M21 3v8h-7zM3 21v-8h7z',
  ],
  scales: [
    's:M12 3v17M4 6h16M8 20.500h8',
    'f:M1 14l3.500-8L8 14c0 2-1.500 3-3.500 3S1 16 1 14zM16 14l3.500-8L23 14c0 2-1.500 3-3.500 3S16 16 16 14z',
  ],
  rally: ['f:M7 4l12 4-12 4z', 's:M6 3v18M3 21h7'],
  turn: ['s:M19 12a7 7 0 11-3-6', 'f:M15 2l6 3-5 4z'],
  drop: ['f:M8 3h8v7h4l-8 9-8-9h4z', 's:M4 21h16'],
  idle: ['f:M12 3a3 3 0 110 6 3 3 0 010-6zM7 11h10l1 5h-3v5H9v-5H6z'],
  // stances and formations
  aggressive: ['f:M12 2l3 7 7-3-3 6 3 6-7-3-3 7-3-7-7 3 3-6-3-6 7 3z'],
  defensive: ['f:M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z', 'd:M11 6h2v12h-2zM7 10h10v2H7z'],
  stand: ['f:M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z'],
  passive: ['s:M12 3a9 9 0 110 18 9 9 0 010-18zM6 6l12 12'],
  line: [
    'f:M2 8h3v3H2zM6.500 8h3v3h-3zM11 8h3v3h-3zM15.500 8h3v3h-3zM20 8h3v3h-3zM4 14h3v3H4zM8.500 14h3v3h-3zM13 14h3v3h-3zM17.500 14h3v3h-3z',
  ],
  box: [
    'f:M4 4h3v3H4zM10.500 4h3v3h-3zM17 4h3v3h-3zM4 10.500h3v3H4zM17 10.500h3v3h-3zM4 17h3v3H4zM10.500 17h3v3h-3zM17 17h3v3h-3z',
    's:M12 10v4M10 12h4',
  ],
  stagger: [
    'f:M3 5h3v3H3zM11 5h3v3h-3zM19 5h3v3h-3zM7 11h3v3H7zM15 11h3v3h-3zM3 17h3v3H3zM11 17h3v3h-3zM19 17h3v3h-3z',
  ],
  flank: [
    'f:M2 8h3v3H2zM6 8h3v3H6zM2 13h3v3H2zM6 13h3v3H6zM15 8h3v3h-3zM19 8h3v3h-3zM15 13h3v3h-3zM19 13h3v3h-3z',
  ],
  // technologies
  age: ['f:M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'],
  shield: [
    'f:M4 4l8-2 8 2v8c0 5-4 8-8 10-4-2-8-5-8-10z',
    'd:M8 7l4-1 4 1v5c0 2-2 4-4 5-2-1-4-3-4-5z',
  ],
  cart: [
    'f:M3 7h15l-2 7H6zM7 15a3 3 0 110 6 3 3 0 010-6zM15 15a3 3 0 110 6 3 3 0 010-6z',
    's:M17 9l5-3',
  ],
  eye: ['f:M1 12c4-7 18-7 22 0-4 7-18 7-22 0z', 'd:M12 8a4 4 0 110 8 4 4 0 010-8z'],
  axe: ['f:M12 3c5-1 8 2 9 7-3-1-6-1-8 1L9 7z', 's:M12 8L4 20'],
  wheat: [
    's:M12 22V9',
    'f:M12 2c2 2 2 4 0 6-2-2-2-4 0-6zM7 6c3 0 4 2 4 5-3 0-4-2-4-5zM17 6c-3 0-4 2-4 5 3 0 4-2 4-5zM7 12c3 0 4 2 4 5-3 0-4-2-4-5zM17 12c-3 0-4 2-4 5 3 0 4-2 4-5z',
  ],
  pick: ['f:M3 8c5-6 13-6 18 0-5-3-13-3-18 0z', 's:M12 5v16'],
  sword: ['f:M20 2l1 4L10 16l-3-3z', 's:M4 13l7 7M3 21l5-5'],
  arrow: ['s:M4 20L18 6M4 20l1-5M4 20l5-1M7 17l1-5M7 17l5-1', 'f:M21 3l-2 7-5-5z'],
  claw: [
    'f:M5 3c5 4 5 10 1 17C3 14 3 8 5 3zM12 2c5 5 5 12 1 19-4-6-4-13-1-19zM19 3c4 5 4 11 0 17-3-6-3-11 0-17z',
  ],
  hide: ['f:M6 3l6 3 6-3 3 4-3 3 1 8-7 4-7-4 1-8-3-3z'],
  boot: ['f:M7 3h7v10l7 3v5H6z', 'd:M8 6h5v2H8z'],
  bow: ['s:M6 3c12 2 14 12 12 18M6 3l12 18M4 20L16 8', 'f:M20 4l-2 6-4-4z'],
  heart: ['f:M12 21C4 15 2 11 3 7c2-5 7-4 9 0 2-4 7-5 9 0 1 4-1 8-9 14z'],
  wing: ['f:M2 18C4 8 12 3 22 4c-1 3-3 5-6 5 1 2-1 4-4 4 0 2-2 4-5 3-2 0-4 1-5 2z'],
  fish: ['f:M2 12c5-7 11-7 15-1l5-4v10l-5-4c-4 6-10 6-15-1z', 'd:M7 10h2v2H7z'],
  anchor: ['s:M12 7v14M7 10h10M4 14c1 5 5 7 8 7s7-2 8-7M12 3a2 2 0 110 4 2 2 0 010-4z'],
  tower: ['f:M6 21l1-11H5V4h3v2h3V4h2v2h3V4h3v6h-2l1 11z', 'd:M11 12h2v4h-2z'],
  gear: [
    'f:M10 2h4l1 3 3 1 3-1 1 4-2 2v2l2 2-1 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-1-4 2-2v-2L2 9l1-4 3 1 3-1z',
    'd:M12 8a4 4 0 110 8 4 4 0 010-8z',
  ],
  flask: ['f:M9 2h6v2l-1 1v4l6 10-2 3H6l-2-3 6-10V5L9 4z', 'd:M9 14h6l2 4H7z'],
  coin: ['f:M12 3a9 9 0 110 18 9 9 0 010-18z', 'd:M11 7h2v10h-2z'],
  flag: ['f:M6 3h14l-4 5 4 5H6z', 's:M5 2v20'],
  star: ['f:M12 2l3 7 7 .5-5.500 4.500 2 7L12 17l-6.500 4 2-7L2 9.500 9 9z'],
  up: ['f:M12 3l8 9h-5v9H9v-9H4z'],
  // interface
  chat: ['f:M3 4h18v12h-9l-5 5v-5H3z', 'd:M7 8h10v1.600H7zM7 11.500h7v1.600H7z'],
  menu: ['s:M4 6h16M4 12h16M4 18h16'],
  tree: ['f:M9 2h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM9 16h6v5H9z', 's:M12 7v9M5 16v-4h14v4'],
  sound: ['f:M3 9h4l6-5v16l-6-5H3z', 's:M16 8c3 2 3 6 0 8'],
  mute: ['f:M3 9h4l6-5v16l-6-5H3z', 's:M16 9l5 6M21 9l-5 6'],
  pause: ['f:M6 4h4v16H6zM14 4h4v16h-4z'],
  play: ['f:M6 3l14 9-14 9z'],
  help: ['s:M8 8c0-5 9-5 9 0 0 4-5 3-5 7', 'f:M10.500 18h3v3h-3z'],
  close: ['s:M5 5l14 14M19 5L5 19'],
} satisfies Record<string, readonly string[]>;

export type Glyph = keyof typeof P;
const paths = (n: string): readonly string[] =>
  (P as Partial<Record<string, string[]>>)[n] ?? P.star;

/** An unknown name gives a star. */
export const svg = (
  n: Glyph | (string & {}),
  c = 'currentColor',
  ink = 'rgba(0,0,0,.62)',
): string =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${paths(n)
    .map((p) =>
      p[0] === 's'
        ? `<path d="${p.slice(2)}" fill="none" stroke="${c}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="${p.slice(2)}" fill="${p[0] === 'd' ? ink : c}"/>`,
    )
    .join('')}</svg>`;

/** A cursor: the symbol with a dark edge beside a pointer tip. */
export const cursor = (n: Glyph, c: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M1 1l0 13 4-3 3 6 3-1-3-6 5-1z" fill="#fff" stroke="#000" stroke-width="1.200"/><g transform="translate(11 10) scale(.86)" stroke-linejoin="round">${paths(
      n,
    )
      .map(
        (p) =>
          `<path d="${p.slice(2)}" fill="${p[0] === 's' ? 'none' : '#000'}" stroke="#000" stroke-width="5"/>`,
      )
      .join('')}${paths(n)
      .map((p) =>
        p[0] === 's'
          ? `<path d="${p.slice(2)}" fill="none" stroke="${c}" stroke-width="2.200" stroke-linecap="round"/>`
          : `<path d="${p.slice(2)}" fill="${p[0] === 'd' ? '#000' : c}"/>`,
      )
      .join('')}</g></svg>`,
  )}") 1 1, auto`;
