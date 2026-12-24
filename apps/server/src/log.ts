// What the server writes down. Never names, addresses, room codes or what players say.

/** One line: the time, what happened, and numbers that go with it. */
export function log(what: string, numbers: Record<string, string | number> = {}): void {
  const rest = Object.entries(numbers).map(([k, v]) => ` ${k}=${v}`);
  console.log(`${new Date().toISOString()} ${what}${rest.join('')}`);
}
