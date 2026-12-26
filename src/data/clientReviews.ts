import type { disciplines } from './jobs';

type Discipline = (typeof disciplines)[number];

const QUOTES: Record<Discipline, string[]> = {
  blender: [
    'The model matched our brief on every measurement. It went straight into the build.',
    'Clean silhouette, sensible object names and no stray geometry. Our art lead was happy.',
    'We dropped the asset into the scene and changed nothing.',
    'Proportions and materials are right where the concept art put them.',
  ],
  blueprints: [
    'The graph reads left to right and did the right thing on the first playtest.',
    'Our designers can follow this logic without asking an engineer.',
    'Every branch behaved in testing, including the case we forgot to mention.',
    'Compiled clean and triggered on cue. We are merging it today.',
  ],
  coding: [
    'All of our test cases passed, and the function is short enough to read in one go.',
    'The edge cases are handled. That saved us a review round.',
    'Correct results and clear names. We need more tickets closed like this.',
    'It returned the right value for every input we threw at it.',
  ],
};

export function hashText(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return hash >>> 0;
}

/** The same contract always gets the same review. */
export function clientReview(jobId: string, track: Discipline): string {
  const quotes = QUOTES[track];
  return quotes[hashText(jobId) % quotes.length];
}
