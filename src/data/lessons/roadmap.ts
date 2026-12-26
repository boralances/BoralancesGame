import type { CodingLanguage } from '@/store/useGameStore';
import { CAPSTONES } from '../capstones';
import { getCodingLessonsByLanguage } from './codingLanguages';
import { tracks } from './studioProjects';
import type { Lesson } from './types';

export interface RoadmapStop {
  id: string;
  title: string;
  href: string;
  minutes?: number;
}

export interface RoadmapStage {
  id: string;
  title: string;
  summary: string;
  skills: string[];
  stops: RoadmapStop[];
  /** Said out loud when a stage has no lessons in this language. */
  empty?: string;
}

const FILES: Record<CodingLanguage, string[]> = {
  python: ['Functions', 'Lists', 'Loops'],
  go: ['Packages', 'Slices', 'Loops'],
  web: ['Functions', 'Arrays', 'Loops'],
  cpp: ['Types', 'Arrays', 'Loops'],
};
const STDLIB: Record<CodingLanguage, string[]> = {
  python: ['json', 're', 'math'],
  go: ['fmt', 'strings', 'math'],
  web: ['JSON', 'Map', 'RegExp'],
  cpp: ['cmath', 'cstring', 'iostream'],
};
const LABEL: Record<CodingLanguage, string> = { python: 'Python', go: 'Go', web: 'web', cpp: 'C++' };

const lessonStop = (l: Lesson): RoadmapStop => ({ id: l.id, title: l.title, href: `/lesson/${l.id}`, minutes: l.estimatedMinutes });

/** The five stages of one language. Every stop is a lesson or capstone that exists; nothing is made up to fill a stage. */
export function codingRoadmap(lang: CodingLanguage): RoadmapStage[] {
  const drills = getCodingLessonsByLanguage(lang);
  const labs = tracks[lang];
  const named = (list: Lesson[], start: string) => list.filter((l) => l.id.startsWith(start));
  // Capstone code runs inside the page, so all of them are JavaScript.
  const capstones = lang === 'web' ? CAPSTONES : [];
  return [
    {
      id: 'editor',
      title: 'Editor and multi-cursor speed',
      summary: 'Move, copy, comment and rename code without the mouse.',
      skills: ['Move lines', 'Multi-cursor', 'Comment toggle'],
      stops: named(drills, `code-${lang}-`).map(lessonStop),
    },
    {
      id: 'basics',
      title: 'First programs and control flow',
      summary: 'Print output, store values, branch and repeat.',
      skills: FILES[lang],
      stops: named(labs, `lab-${lang}-start-`).map(lessonStop),
    },
    {
      id: 'library',
      title: 'Standard library and data pipelines',
      summary: 'Read, clean, search and count data with built-in tools.',
      skills: STDLIB[lang],
      stops: [...named(labs, `lab-${lang}-library-`), ...named(labs, `lab-${lang}-text-`)].map(lessonStop),
    },
    {
      id: 'functions',
      title: 'Unit-tested function labs',
      summary: 'Write functions that pass a table of real inputs.',
      skills: ['Unit tests', 'Edge cases', 'Return values'],
      stops: [
        ...named(drills, `project-${lang}-`),
        ...labs.filter((l) => new RegExp(`^lab-${lang}-\\d+$`).test(l.id)),
      ].map(lessonStop),
    },
    {
      id: 'projects',
      title: 'Full interactive projects',
      summary: 'Build something complete that people can click, play and share.',
      skills: lang === 'web' ? ['HTML', 'CSS', 'DOM events', 'Game logic'] : ['Your own files', 'Real input'],
      stops: [
        ...named(labs, 'lab-site-').map(lessonStop),
        ...capstones.map((c) => ({ id: `capstone-${c.id}`, title: `${c.title} capstone`, href: `/capstone?project=${c.id}` })),
      ],
      empty: `There is no guided ${LABEL[lang]} project yet. The IDE has a ${LABEL[lang]} starter project you can grow into your own.`,
    },
  ];
}
