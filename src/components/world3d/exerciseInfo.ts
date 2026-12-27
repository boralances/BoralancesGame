/** The three programs every map asks for, in the order of the engine's `exercises`. */
export const EXERCISES: Array<{ title: string; goal: (par: number) => string }> = [
  { title: 'Core Route', goal: () => 'Collect every gem and reach the exit, in as many actions as you need.' },
  { title: 'Optimal Par', goal: (par) => `The map is mirrored. Collect every gem and exit in at most ${par} actions.` },
  { title: 'Mastery Variant', goal: (par) => `The map is rotated. Start with Survey, use Traverse instead of Move, and exit within ${par} actions.` },
];
