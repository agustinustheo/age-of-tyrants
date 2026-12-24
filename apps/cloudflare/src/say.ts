// Talking to a page over its socket.
import type { FromRelay, Refusal } from '@tyrants/net/relay';

/** A socket that has closed meanwhile hears nothing, and that is no fault. */
export function tell(ws: WebSocket, m: FromRelay | string): void {
  try {
    ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  } catch {
    /* it has gone */
  }
}

export function hangUp(ws: WebSocket, code: number): void {
  try {
    ws.close(code);
  } catch {
    /* it has gone */
  }
}

/** The two ends of a new connection: ours, and the answer that gives the page the other one. */
export function newSocket(): { ours: WebSocket; answer: Response } {
  const { 0: theirs, 1: ours } = new WebSocketPair();
  return { ours, answer: new Response(null, { status: 101, webSocket: theirs }) };
}

/**
 * Tells a page why it may not come in. A page cannot see why a connection was refused, so it gets one, and hears it
 * there.
 */
export function refuse(no: Refusal, urls: string[]): Response {
  const { ours, answer } = newSocket();
  ours.accept();
  tell(ours, { no, u: urls });
  hangUp(ours, 1008);
  return answer;
}

/**
 * What a failed call to an object means for the player. On the free plan every call fails once the allowance of the day
 * is used up. "Exceeded allowed duration in Durable Objects free tier." is one of the messages; the documentation only
 * says that there is an error. Everything else passes: the object is moving, or has new code.
 */
export const refusalFor = (e: unknown): Refusal =>
  /free tier|exceeded (allowed|the account)/i.test(String(e)) ? 'today' : 'stopping';
