import { avatarId } from '@/data/avatars';
import { KEYBOARD_LAYOUT_IDS } from '@/lib/keyboardLayouts';

/** Defensive hydration for saved profiles. Unknown or malformed fields fall back to defaults. */
export const STORE_VERSION = 2;
export const MAX_SNAPSHOTS = 12;
export const MAX_SNAPSHOT_CHARS = 45 * 1024;

type Check = (value: unknown) => boolean;
const isString: Check = (v) => typeof v === 'string';
const isNumber: Check = (v) => typeof v === 'number' && Number.isFinite(v);
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const oneOf = (...allowed: string[]): Check => (v) => allowed.includes(v as string);
const nullableString: Check = (v) => v === null || isString(v);
const isTrack = oneOf('blender', 'blueprints', 'coding', 'writing');

const isTriple: Check = (v) => Array.isArray(v) && v.length === 3 && v.every(isNumber);
const isMesh: Check = (v) =>
  isObject(v) &&
  isString(v.id) &&
  isString(v.type) &&
  isTriple(v.position) &&
  isTriple(v.rotation) &&
  isTriple(v.scale) &&
  Array.isArray(v.extrusions);

/** Fields whose valid values are narrower than the type of their default. */
const FIELD_CHECKS: Record<string, Check> = {
  lastPracticeDate: nullableString,
  lastFreezeSavedDate: nullableString,
  dailyActivityDate: nullableString,
  activeTrack: isTrack,
  osMode: oneOf('windows', 'mac'),
  themeId: oneOf('aurora', 'cyberpunk', 'matrix', 'ember', 'arctic'),
  keyboardTheme: oneOf('midnight', 'vaporwave', 'carbon', 'mint'),
  switchProfile: oneOf('thock', 'clicky', 'linear'),
  skillLevel: oneOf('beginner', 'intermediate', 'advanced'),
  codingLanguage: oneOf('python', 'go', 'web', 'cpp'),
  blenderDefaultShading: oneOf('solid', 'wireframe', 'material'),
  world3dMode: oneOf('blocks', 'python', 'js', 'blueprints'),
  keyboardLayout: oneOf(...KEYBOARD_LAYOUT_IDS),
  uiLanguage: oneOf('en', 'tr'),
};

/** Element rules for arrays and value rules for maps. Invalid entries are dropped one by one. */
const ENTRY_CHECKS: Record<string, Check> = {
  learningOrder: isTrack,
  enabledTracks: isTrack,
  reactionTimesMs: isNumber,
  computeItCompleted: isNumber,
  completedLessonIds: isString,
  completedJobs: isString,
  studioBonusIds: isString,
  defeatedBossIds: isString,
  unlockedSkins: isString,
  claimedAchievementIds: isString,
  claimedDailyQuestIds: isString,
  dailyXpHistory: isNumber,
  writingPageStars: isNumber,
  world3dStars: isNumber,
  speedRecords: isNumber,
  accuracyRecords: isNumber,
  practiceRecords: isNumber,
  typingMisses: isNumber,
  typingHits: isNumber,
  blitzRuns: (v) =>
    isObject(v) && isNumber(v.score) && isNumber(v.avgMs) && Array.isArray(v.pace) && v.pace.length <= 600 && v.pace.every(isNumber),
  savedMaps: isString,
  verifiedMaps: (v) => v === true,
  lessonBestScores: (v) =>
    isObject(v) && isNumber(v.accuracy) && isNumber(v.avgMs) && isNumber(v.xpEarned),
  codingProgress: (v) =>
    isObject(v) && isNumber(v.step) && isNumber(v.xp) && Array.isArray(v.times) && v.times.every(isNumber),
  capstoneStages: (v) => Array.isArray(v) && v.every(isNumber),
  capstoneWork: (v) =>
    isObject(v) &&
    (v.code === undefined || isString(v.code)) &&
    (v.meshes === undefined || (Array.isArray(v.meshes) && v.meshes.every(isMesh))) &&
    (v.graph === undefined ||
      (isObject(v.graph) &&
        Array.isArray(v.graph.nodes) &&
        v.graph.nodes.every((n) => isObject(n) && isObject(n.data) && isObject(n.position)) &&
        Array.isArray(v.graph.edges) &&
        v.graph.edges.every(isObject))),
  portfolioSnapshots: (v) =>
    isObject(v) &&
    isString(v.id) &&
    isString(v.title) &&
    isString(v.createdAt) &&
    isString(v.dataUrl) &&
    (v.dataUrl as string).startsWith('data:image/') &&
    (v.dataUrl as string).length <= MAX_SNAPSHOT_CHARS,
};

const NEVER_EMPTY = new Set(['learningOrder', 'enabledTracks', 'unlockedSkins']);

/** Merge `raw` over `base`, copying only known data fields that hold usable values. */
export function sanitizeProfile<T extends object>(raw: unknown, base: T): T {
  const result = { ...base } as Record<string, unknown>;
  if (!isObject(raw)) return result as T;
  for (const [key, fallback] of Object.entries(base)) {
    if (typeof fallback === 'function' || !Object.hasOwn(raw, key)) continue;
    const value = raw[key];
    const entry = ENTRY_CHECKS[key];
    if (FIELD_CHECKS[key]) {
      if (FIELD_CHECKS[key](value)) result[key] = value;
    } else if (Array.isArray(fallback)) {
      if (!Array.isArray(value)) continue;
      const clean = entry ? value.filter(entry) : value;
      if (clean.length || !NEVER_EMPTY.has(key)) result[key] = clean;
    } else if (isObject(fallback)) {
      if (!isObject(value)) continue;
      result[key] = Object.fromEntries(Object.entries(value).filter(([, v]) => !entry || entry(v)));
    } else if (typeof value === typeof fallback && (typeof value !== 'number' || Number.isFinite(value))) {
      result[key] = value;
    }
  }
  if (isString(result.avatarIcon)) result.avatarIcon = avatarId(result.avatarIcon as string);
  if (Array.isArray(result.portfolioSnapshots))
    result.portfolioSnapshots = result.portfolioSnapshots.slice(-MAX_SNAPSHOTS);
  return result as T;
}

/** Upgrade any older save. Version 0/1 saves only know today's XP, so seed the heatmap with it. */
export function migrateProfile(persisted: unknown, version: number): Record<string, unknown> {
  if (!isObject(persisted)) return {};
  const next = { ...persisted };
  if (version < 2) {
    const { lastPracticeDate: day, todayXp: xp } = next;
    const history = isObject(next.dailyXpHistory) ? next.dailyXpHistory : {};
    if (isString(day) && isNumber(xp) && (xp as number) > 0 && history[day as string] === undefined)
      next.dailyXpHistory = { ...history, [day as string]: xp };
  }
  return next;
}

/** The data half of the store: everything except actions. */
export function profileData(state: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(state).filter(([, v]) => typeof v !== 'function'));
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export type ProfileSummary = { ok: true; text: string } | { ok: false; text: string };

/** Validate an exported file before it replaces anything. */
export function inspectProfile(json: string, known: object): ProfileSummary {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, text: 'This file is not valid JSON. Choose a KeyCraft profile export.' };
  }
  if (!isObject(raw) || !isNumber(raw.xp) || !Array.isArray(raw.completedLessonIds))
    return { ok: false, text: 'This file is not a KeyCraft profile. Your progress is unchanged.' };
  const clean = sanitizeProfile(raw, profileData(known)) as {
    avatarName: string; xp: number; completedLessonIds: string[]; completedJobs: string[];
  };
  const jobs = Array.isArray(raw.completedJobs) ? clean.completedJobs.length : 0;
  return {
    ok: true,
    text: `${clean.avatarName}: ${clean.xp.toLocaleString('en-US')} XP, ${count(clean.completedLessonIds.length, 'lesson')} and ${count(jobs, 'contract')}`,
  };
}
