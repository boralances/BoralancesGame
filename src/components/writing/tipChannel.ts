import { KEYBOARD_LAYOUT_IDS, type KeyboardLayoutId } from '@/lib/keyboardLayouts';
import type { Tip } from './fingers';

/** What the two pages know about each other beside the fingertips. */
export interface LinkInfo {
  latencyMs?: number;
  /** The computer's keyboard layout, for the letters on the phone's guide. */
  layout?: KeyboardLayoutId;
}

export interface ChannelOptions {
  /** Set on the computer. The phone only sends. */
  receive?: (tips: Tip[]) => void;
  onInfo?: (info: LinkInfo) => void;
  layout?: KeyboardLayoutId;
}

const PING_MS = 1000;
const MAX_MESSAGE = 3000;
const FINGER = /^(thumb|(left|right)-(index|middle|ring|pinky))$/;

const isTips = (data: unknown): data is Tip[] =>
  Array.isArray(data) && data.length <= 10 && data.every((t) => Number.isFinite(t?.x) && Number.isFinite(t?.y) && FINGER.test(t.finger));

/**
 * Reads one message. Fingertips are an array, as in every earlier version.
 * The phone's {ping, rtt} and the computer's {pong, layout} are objects, which older pages skip.
 */
export function readMessage(text: unknown, options: ChannelOptions, reply: (message: object) => void, now = performance.now()): void {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE) return;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return;
  }
  if (isTips(data)) return options.receive?.(data);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return;
  const { ping, rtt, pong, layout } = data as Record<string, unknown>;
  if (options.receive && Number.isFinite(ping)) {
    reply({ pong: ping, layout: options.layout });
    if (Number.isFinite(rtt)) options.onInfo?.({ latencyMs: rtt as number });
  } else if (!options.receive && Number.isFinite(pong)) {
    options.onInfo?.({
      latencyMs: Math.max(0, (now - (pong as number)) / 2),
      layout: KEYBOARD_LAYOUT_IDS.find((id) => id === layout),
    });
  }
}

/** Wires messages and, on the phone, a ping every second. Returns a function that stops the pings. */
export function wireChannel(channel: RTCDataChannel, options: ChannelOptions): () => void {
  let latencyMs: number | undefined;
  const reply = (message: object) => {
    if (channel.readyState === 'open') channel.send(JSON.stringify(message));
  };
  const withLatency: ChannelOptions = {
    ...options,
    onInfo: (info) => {
      latencyMs = info.latencyMs;
      options.onInfo?.(info);
    },
  };
  channel.onmessage = ({ data }) => readMessage(data, withLatency, reply);
  if (options.receive) return () => {};
  const timer = setInterval(() => reply({ ping: performance.now(), rtt: latencyMs }), PING_MS);
  return () => clearInterval(timer);
}
