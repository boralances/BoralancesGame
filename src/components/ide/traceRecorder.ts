import type { RawStep, Snap, TraceScope } from '@/components/ide/traceTypes';

type Readers = Record<string, () => unknown>;

interface Frame {
  id: number;
  name: string;
  line: number;
  parent: Frame | null;
  done: boolean;
  last?: [Readers, Readers, Readers];
}

export interface RecorderHost {
  max: number;
  /** Text printed since the last call. */
  printed: () => string;
  send: (step: RawStep) => void;
  /** Called once when the step limit is reached. */
  full: () => void;
}

/**
 * The worker side of Step Debug for JavaScript and TypeScript. The short method names are what instrumentScript()
 * writes into the program. Like that function, this one is sent as source text and uses nothing from outside.
 */
export function makeRecorder(host: RecorderHost) {
  const MAX_ITEMS = 50;
  const MAX_TEXT = 200;
  const MAX_VALUES = 400;
  const MAX_DEPTH = 4;
  const MAX_STACK = 40;
  // Taken now, because a program may replace the methods of built-in classes.
  const mapEntries = Map.prototype.entries;
  const setValues = Set.prototype.values;
  const dateTime = Date.prototype.getTime;
  const dateText = Date.prototype.toISOString;
  const describe = Object.getOwnPropertyDescriptor;
  const protoOf = Object.getPrototypeOf;
  const keysOf = Object.keys;
  const mapSize = describe(Map.prototype, 'size')!.get!;
  const setSize = describe(Set.prototype, 'size')!.get!;

  // Looking into a Proxy would run its handler, which is part of the program, so every new one is remembered.
  const proxies = new WeakSet<object>();
  const NativeProxy = Proxy;
  const remember = (made: object) => {
    proxies.add(made);
    return made;
  };
  globalThis.Proxy = new NativeProxy(NativeProxy, {
    construct: (_, [target, handler]) => remember(new NativeProxy(target, handler)),
    get(target, key) {
      if (key !== 'revocable') return Reflect.get(target, key);
      return (of: object, handler: ProxyHandler<object>) => {
        const made = NativeProxy.revocable(of, handler);
        remember(made.proxy);
        return made;
      };
    },
  });

  let ids = 0;
  let count = 0;
  let closed = false;
  // True while a value is being read, so code that a Proxy runs then is not recorded.
  let reading = false;
  let returned: [string, Snap] | undefined;
  let crash: { frame: Frame; scopes: TraceScope[] } | null = null;
  const main: Frame = { id: 0, name: 'program', line: 1, parent: null, done: false };
  let current: Frame = main;

  const cut = (text: string) => (text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + '…' : text);

  /** The name of the class of an object, found without running a getter. */
  function className(value: object): string {
    for (let proto = protoOf(value), i = 0; proto && i < 5; proto = protoOf(proto), i++) {
      const maker = describe(proto, 'constructor');
      if (!maker || typeof maker.value !== 'function') continue;
      const name = describe(maker.value, 'name');
      return name && typeof name.value === 'string' && name.value ? name.value.slice(0, 60) : 'Object';
    }
    return 'Object';
  }

  function snapshot(root: unknown): Snap {
    let room = MAX_VALUES;
    const path: object[] = [];
    function view(value: unknown): Snap {
      room--;
      if (value === null) return ['null', 'null'];
      if (value === undefined) return ['undefined', 'undefined'];
      if (typeof value === 'string') return ['string', cut(value)];
      if (typeof value === 'number') return ['number', Object.is(value, -0) ? '-0' : String(value)];
      if (typeof value === 'boolean') return ['boolean', String(value)];
      if (typeof value === 'bigint') return ['bigint', cut(String(value))];
      if (typeof value === 'symbol') return ['symbol', cut(String(value))];
      if (proxies.has(value as object)) return ['object', 'Proxy, not read'];
      if (typeof value === 'function') {
        const name = describe(value, 'name');
        const kind = describe(value, 'prototype');
        const isClass = kind && kind.writable === false;
        return [isClass ? 'class' : 'function', name && typeof name.value === 'string' ? name.value.slice(0, 60) : ''];
      }
      const object = value as object;
      if (path.includes(object)) return ['circular', 'points back to itself'];
      if (object instanceof Error) {
        const message = describe(object, 'message');
        return ['object', cut(className(object) + (message && typeof message.value === 'string' && message.value ? ': ' + message.value : ''))];
      }
      if (object instanceof Date) return ['object', isNaN(dateTime.call(object)) ? 'Invalid Date' : dateText.call(object)];
      if (object instanceof RegExp) return ['object', cut(String(object))];

      const deep = path.length >= MAX_DEPTH;
      const children: [string, Snap][] = [];
      let total = 0;
      const add = (key: string, read: () => Snap) => {
        if (!deep && children.length < MAX_ITEMS && room > 0) children.push([key, read()]);
      };
      path.push(object);
      let kind = 'object';
      let text = className(object);
      if (Array.isArray(object) || ArrayBuffer.isView(object)) {
        const list = object as unknown[];
        kind = 'list';
        total = object instanceof DataView ? 0 : list.length;
        text = (Array.isArray(object) ? 'Array' : text) + `(${total})`;
        for (let i = 0; i < total && i < MAX_ITEMS && !deep; i++) {
          const slot = describe(list, String(i));
          add(String(i), () => (!slot ? ['empty', 'empty'] : 'value' in slot ? view(slot.value) : ['getter', 'getter, not read']));
        }
      } else if (object instanceof Map) {
        kind = 'map';
        total = mapSize.call(object);
        text += `(${total})`;
        const entries = mapEntries.call(object);
        for (let i = 0; i < total && i < MAX_ITEMS && !deep; i++) {
          const [key, item] = entries.next().value as [unknown, unknown];
          const shown = view(key);
          add(shown[0] === 'string' ? JSON.stringify(shown[1]) : shown[1], () => view(item));
        }
      } else if (object instanceof Set) {
        kind = 'set';
        total = setSize.call(object);
        text += `(${total})`;
        const values = setValues.call(object);
        for (let i = 0; i < total && i < MAX_ITEMS && !deep; i++) {
          const item = values.next().value;
          add(String(i), () => view(item));
        }
      } else {
        const keys = keysOf(object);
        total = keys.length;
        for (let i = 0; i < total && i < MAX_ITEMS && !deep; i++) {
          const slot = describe(object, keys[i]);
          add(keys[i].slice(0, 60), () => (slot && 'value' in slot ? view(slot.value) : ['getter', 'getter, not read']));
        }
      }
      path.pop();
      return [kind, text, children, total];
    }
    try {
      return view(root);
    } catch {
      return ['object', 'cannot be shown'];
    }
  }

  function readScopes(frame: Frame): TraceScope[] {
    const labels = ['Local', 'Closure', 'Global'];
    const scopes: TraceScope[] = [];
    if (!frame.last) return scopes;
    reading = true;
    for (let i = 0; i < 3; i++) {
      const variables: [string, Snap][] = [];
      for (const name of keysOf(frame.last[i])) {
        let value: unknown;
        try {
          value = frame.last[i][name]();
        } catch {
          // Declared further down, so it has no value yet.
          continue;
        }
        variables.push([name, snapshot(value)]);
      }
      if (variables.length) scopes.push([labels[i], variables]);
    }
    reading = false;
    return scopes;
  }

  function record(kind: RawStep['kind'], frame: Frame, scopes = readScopes(frame)) {
    if (closed) return;
    const stack: [string, number][] = [];
    for (let at: Frame | null = frame; at && stack.length < MAX_STACK; at = at.parent) stack.push([at.name, at.line]);
    host.send({ kind, line: frame.line, frame: frame.id, stack, scopes, returned, more: host.printed() });
    returned = undefined;
    if (++count >= host.max && kind === 'line') {
      closed = true;
      host.full();
    }
  }

  return {
    m: main,
    /** Statement: `line` is about to run. */
    s(frame: Frame, line: number, local: Readers, closure: Readers, global: Readers) {
      if (closed || reading) return;
      crash = null;
      current = frame;
      frame.line = line;
      frame.last = [local, closure, global];
      record('line', frame);
    },
    /** Function entered. */
    f(name: string, line: number): Frame {
      const frame: Frame = { id: ++ids, name, line, parent: reading ? null : current, done: false };
      if (!reading) {
        crash = null;
        current = frame;
      }
      return frame;
    },
    /** A value is returned. */
    r(frame: Frame, value: unknown) {
      frame.done = true;
      if (!closed && !reading && frame !== main) {
        reading = true;
        returned = [frame.name, snapshot(value)];
        reading = false;
      }
      return value;
    },
    /** The function ended without an error. */
    d(frame: Frame) {
      frame.done = true;
    },
    /** The function is left, with or without an error. */
    x(frame: Frame) {
      if (closed || reading) return;
      if (!frame.done && !crash) crash = { frame, scopes: readScopes(frame) };
      if (frame.parent) current = frame.parent;
    },
    /** The function waits, so its caller goes on. */
    w(frame: Frame, value: unknown) {
      if (!reading && frame.parent) current = frame.parent;
      return value;
    },
    /** Values of a for...of loop. Stops at the loop's line again before each further round. */
    i(stop: () => void, source: string, values: Iterable<unknown>) {
      if (values === null || values === undefined || typeof values[Symbol.iterator] !== 'function')
        throw new TypeError(source + ' is not iterable');
      return (function* () {
        for (const value of values) {
          yield value;
          stop();
        }
      })();
    },
    /** The program reached its last line. */
    e(local: Readers, closure: Readers, global: Readers) {
      main.last = [local, closure, global];
      main.done = true;
    },
    finish() {
      record('end', main);
    },
    fail() {
      if (crash) record('error', crash.frame, crash.scopes);
      else record('error', main);
    },
  };
}
