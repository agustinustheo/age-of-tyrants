// WebSocket frames, just enough of RFC 6455 for short text messages.
import { createHash } from 'node:crypto';

const MORE = 0;
export const TEXT = 1;
export const CLOSE = 8;
export const PING = 9;
export const PONG = 10;
const EMPTY = Buffer.alloc(0);
const UTF8 = new TextDecoder('utf-8', { fatal: true });

/** The answer to the key in a browser's request. */
export const acceptKey = (key: string): string =>
  createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');

export function frame(op: number, body: Buffer): Buffer {
  const L = body.length;
  if (L < 126) {
    return Buffer.concat([Buffer.from([128 | op, L]), body]);
  }
  if (L < 65536) {
    return Buffer.concat([Buffer.from([128 | op, 126, L >> 8, L & 255]), body]);
  }
  const head = Buffer.alloc(10);
  head[0] = 128 | op;
  head[1] = 127;
  head.writeBigUInt64BE(BigInt(L), 2);
  return Buffer.concat([head, body]);
}

interface Handlers {
  message(text: string): void;
  ping(body: Buffer): void;
  /** The other end says goodbye. */
  close(body: Buffer): void;
  /** Too long (1009), invalid UTF-8 (1007), or not a frame a browser would send (1002). */
  broken(code: number): void;
  stopped?(): boolean;
}

/** Takes bytes as they come in and calls back for every whole message of at most `most` bytes. */
export function frameReader(most: number, on: Handlers): (chunk: Buffer) => void {
  let buf: Buffer = EMPTY;
  let parts: Buffer[] = [];
  let size = 0;
  let done = false;
  const fail = (code: number) => {
    done = true;
    buf = EMPTY;
    parts = [];
    on.broken(code);
  };
  return (chunk) => {
    if (done || !chunk.length || on.stopped?.()) {
      return;
    }
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (!done && !on.stopped?.() && buf.length >= 2) {
      const last = (buf[0] & 128) !== 0;
      const op = buf[0] & 15;
      const control = op >= 8;
      let L = buf[1] & 127;
      let at = 2;
      if (
        (buf[0] & 0x70) !== 0 ||
        !(buf[1] & 128) ||
        (op !== MORE && op !== TEXT && op !== CLOSE && op !== PING && op !== PONG) ||
        (control && (!last || L > 125 || (op === CLOSE && L === 1)))
      ) {
        return fail(1002);
      }
      if (L === 126) {
        if (buf.length < 4) {
          return;
        }
        L = buf.readUInt16BE(2);
        at = 4;
      } else if (L === 127) {
        if (buf.length < 10) {
          return;
        }
        const big = buf.readBigUInt64BE(2);
        L = big > BigInt(most) ? most + 1 : Number(big);
        at = 10;
      }
      if (!control) {
        if ((op === TEXT) === !!parts.length || parts.length >= 64) {
          return fail(1002);
        }
        if (L + size > most) {
          return fail(1009);
        }
      }
      if (buf.length < at + 4 + L) {
        return;
      }
      const mask = buf.subarray(at, at + 4);
      const body = Buffer.from(buf.subarray(at + 4, at + 4 + L));
      for (let i = 0; i < L; i++) {
        body[i] ^= mask[i & 3];
      }
      buf = buf.length === at + 4 + L ? EMPTY : buf.subarray(at + 4 + L);
      if (op === CLOSE) {
        done = true;
        buf = EMPTY;
        return on.close(body);
      }
      if (op === PING) {
        on.ping(body);
        continue;
      }
      if (op === PONG) {
        continue;
      }
      parts.push(body);
      size += L;
      if (last) {
        let text: string;
        try {
          text = UTF8.decode(parts.length === 1 ? parts[0] : Buffer.concat(parts));
        } catch {
          return fail(1007);
        }
        parts = [];
        size = 0;
        on.message(text);
      }
    }
  };
}
