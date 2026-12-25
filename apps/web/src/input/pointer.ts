// Where the pointer is and what it drags.

/** The middle button moves the map. */
export interface MapDrag {
  mid: true;
  x: number;
  y: number;
  box?: undefined;
  touch?: undefined;
}
/** The left button, or a finger. */
export interface BoxDrag {
  mid?: undefined;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Draws a box to select with. */
  box?: boolean;
  touch?: boolean;
  /** A finger that moves the map, or the mouse of someone who only watches. */
  pan?: boolean;
  /** It has gone further than a click would. */
  moved?: boolean;
}

export class Pointer {
  x = 0;
  y = 0;
  /** A mouse over the battlefield, not over a panel. */
  inside = false;
  /** A mouse is on the page, so its edges scroll the map. */
  edge = false;
  /** When it last moved. */
  at = 0;
  drag: MapDrag | BoxDrag | null = null;
  /** The last click on something, to notice a double click. */
  last: { type: string; t: number; x: number; y: number } | null = null;
}
