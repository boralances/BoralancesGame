import {labs} from './studioProjects';
import {season} from '../season';
import {modeling,scenarios} from './workshops';
import { designLabs } from './designLabs';
import { gameLabs } from './gameLabs';
import type { CodingLanguage, TrackId } from '@/store/useGameStore';
import { BLENDER_LESSONS } from './blenderLessons';
import { generateExtraBlenderLessons } from './blenderGenerated';
import { BLUEPRINT_LESSONS } from './blueprintLessons';
import { generateExtraBlueprintLessons } from './blueprintGenerated';
import { CODING_LESSONS } from './codingLessons';
import { generateExtraCodingLessons } from './codingGenerated';
import {
  ALL_LANGUAGE_CODING_LESSONS,
  getCodingLessonsByLanguage,
} from './codingLanguages';
import { WRITING_LESSONS } from './writingLessons';
import { generateExtraWritingLessons } from './writingGenerated';
import type { Lesson, TrackMeta } from './types';

export const TRACKS: TrackMeta[] = [
  {
    id: 'blender',
    name: 'Blender 3D',
    shortName: 'Blender 3D',
    tagline: 'Build props from primitives, refine their edges and finish each surface.',
    accentHex: '#fb923c',
    badgeClass: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
    btnClass: 'duo-btn-orange',
  },
  {
    id: 'blueprints',
    name: 'Unreal Engine 5 Blueprints',
    shortName: 'UE5 Blueprints',
    tagline: 'Create movement, decision gates and wave systems in a working graph.',
    accentHex: '#38bdf8',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
    btnClass: 'duo-btn-cyan',
  },
  {
    id: 'coding',
    name: 'Coding (VS Code)',
    shortName: 'VS Code',
    tagline: 'Write functions from scratch, handle edge cases and test loops against real inputs.',
    accentHex: '#34d399',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    btnClass: 'duo-btn-emerald',
  },
  {
    id: 'writing',
    name: 'Typing & Writing',
    shortName: 'Typing',
    tagline: 'Build speed and accuracy with guided ten-finger drills.',
    accentHex: '#f472b6',
    badgeClass: 'bg-pink-500/20 text-pink-200 border-pink-400/40',
    btnClass: 'duo-btn-pink',
  },
];

const ALL_BLENDER: Lesson[] = [...BLENDER_LESSONS, ...generateExtraBlenderLessons(), ...designLabs,...modeling,...season("blender")];
const ALL_BLUEPRINTS: Lesson[] = [...BLUEPRINT_LESSONS, ...generateExtraBlueprintLessons(), ...gameLabs,...scenarios.map(s=>s.lesson),...season("blueprints")];
const ALL_CODING: Lesson[] = [...CODING_LESSONS, ...generateExtraCodingLessons()];
const ALL_WRITING: Lesson[] = [...WRITING_LESSONS, ...generateExtraWritingLessons()];

export const ALL_LESSONS: Lesson[] = [
  ...ALL_BLENDER,
  ...ALL_BLUEPRINTS,
  ...ALL_CODING,
  ...ALL_LANGUAGE_CODING_LESSONS,
  ...ALL_WRITING,
];

export { getCodingLessonsByLanguage };

const LESSONS_BY_TRACK: Record<TrackId, Lesson[]> = {
  blender: ALL_BLENDER,
  blueprints: ALL_BLUEPRINTS,
  coding: ALL_CODING,
  writing: ALL_WRITING,
};

const LESSON_MAP = new Map<string, Lesson>(ALL_LESSONS.map((l) => [l.id, l]));

export function getLessonsByTrack(track: TrackId): Lesson[] {
  return LESSONS_BY_TRACK[track] ?? ALL_BLENDER;
}

export function getLessonById(lessonId: string): Lesson | undefined {
  return LESSON_MAP.get(lessonId)??labs.find(l=>l.id===lessonId);
}

export const TOTAL_LEVELS_COUNT = ALL_LESSONS.length;

export function getStudioRank(xp: number): { title: string; nextXp: number; level: number } {
  if (xp >= 15000) return { title: 'Principal Director', nextXp: 25000, level: 5 };
  if (xp >= 6000) return { title: 'Senior Architect', nextXp: 15000, level: 4 };
  if (xp >= 2000) return { title: 'Studio Specialist', nextXp: 6000, level: 3 };
  if (xp >= 400) return { title: 'Junior Creator', nextXp: 2000, level: 2 };
  return { title: 'Apprentice', nextXp: 400, level: 1 };
}

export function getTrackMeta(track: TrackId): TrackMeta {
  return TRACKS.find((t) => t.id === track) ?? TRACKS[0];
}
