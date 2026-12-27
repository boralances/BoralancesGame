/** One value as it was at one moment: [kind, text, children, number of children the real value has]. */
export type Snap = [kind: string, text: string, children?: [string, Snap][], total?: number];

/** Everything a program could see at one stop, in the order Local, Closure, Global. */
export type TraceScope = [label: string, variables: [string, Snap][]];

export interface TraceStep {
  /** `end`: the program is done. `error`: it stopped here with an error. */
  kind: 'line' | 'end' | 'error';
  /** The line that runs next, counted from 1. For `error`, the line that failed. */
  line: number;
  /** One number per function call, so two calls of the same function can be told apart. */
  frame: number;
  /** Innermost call first: [function name, line]. */
  stack: [string, number][];
  scopes: TraceScope[];
  /** The last call that returned a value since the step before. */
  returned?: [string, Snap];
  /** How much of the output was printed before this step. */
  out: number;
}

/** A step as the worker sends it. `more` is the text printed since the last one. */
export type RawStep = Omit<TraceStep, 'out'> & { more: string };

export const MAX_STEPS = 500;
