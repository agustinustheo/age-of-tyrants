// Takes private things out of an event on its way to Sentry, in the browser and on the server alike.
import type { Event, ExhaustiveDataCollection } from '@sentry/core';
import { cleanFile, cleanText } from './clean.ts';

function cleanValue(v: unknown, depth: number, seen: Set<object>): unknown {
  if (typeof v === 'string') return cleanText(v);
  if (!v || typeof v !== 'object') return v;
  if (seen.has(v) || depth <= 0) return seen.has(v) ? '[circular]' : '[depth]';
  const p: unknown = Object.getPrototypeOf(v);
  if (!Array.isArray(v) && p !== Object.prototype && p !== null) return v;
  seen.add(v);
  const out = Array.isArray(v)
    ? v.map((x) => cleanValue(x, depth - 1, seen))
    : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cleanValue(x, depth - 1, seen)]));
  seen.delete(v);
  return out;
}

export function scrub(event: Event): Event {
  delete event.user;
  delete event.server_name;
  event.message &&= cleanText(event.message);
  event.extra &&= cleanValue(event.extra, 4, new Set()) as Record<string, unknown>;
  for (const x of event.exception?.values ?? []) {
    x.value = x.value && cleanText(x.value);
    for (const f of x.stacktrace?.frames ?? []) {
      f.filename = f.filename && cleanFile(f.filename);
      f.abs_path = f.abs_path && cleanFile(f.abs_path);
      delete f.vars;
    }
  }
  return event;
}

/** Nothing the SDK could gather by itself. A new kind of data in a later version fails the type check here. */
export const NOTHING: ExhaustiveDataCollection = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  frameContextLines: 0,
};
