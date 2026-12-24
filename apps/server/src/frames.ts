// WebSocket frames, just enough of RFC 6455 for short text messages.
import { createHash } from 'node:crypto';

const MORE = 0;
export const TEXT = 1;
export const CLOSE = 8;
export const PING = 9;
export const PONG = 10;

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
  /** Too long, or not a frame a browser would send. */
  broken(): void;
}

/** Takes bytes as they come in and calls back for every whole message of at most `most` bytes. */
export function frameReader(most: number, on: Handlers): (chunk: Buffer) => void {
  let buf: Buffer = Buffer.alloc(0);
  let parts: Buffer[] = [];
  let size = 0;
  return (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    while (buf.length >= 2) {
      const last = buf[0] & 128;
      const op = buf[0] & 15;
      let L = buf[1] & 127;
      let at = 2;
      if (!(buf[1] & 128)) {
        on.broken();
        return;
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
        L = Number(buf.readBigUInt64BE(2));
        at = 10;
      }
      if (L + size > most) {
        on.broken();
        return;
      }
      if (buf.length < at + 4 + L) {
        return;
      }
      const mask = buf.subarray(at, at + 4);
      const body = Buffer.from(buf.subarray(at + 4, at + 4 + L));
      for (let i = 0; i < L; i++) {
        body[i] ^= mask[i & 3];
      }
      buf = buf.subarray(at + 4 + L);
      if (op === CLOSE) {
        on.close(body);
        return;
      }
      if (op === PING) {
        on.ping(body);
        continue;
      }
      if (op === PONG) {
        continue;
      }
      if (op !== MORE && op !== TEXT) {
        on.broken();
        return;
      }
      parts.push(body);
      size += L;
      if (last) {
        on.message(Buffer.concat(parts).toString());
        parts = [];
        size = 0;
      }
    }
  };
}
