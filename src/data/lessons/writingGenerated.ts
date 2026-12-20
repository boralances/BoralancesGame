import type { Lesson, WritingChallenge } from './types';
import { getLessonTier } from './briefingHelper';

const CHAPTERS = [
  'Chapter 1: Home Row & Touch-Typing Flow',
  'Chapter 2: Punctuation & Dev Syntax Typing',
  'Chapter 3: Speed Burst Sprints',
  'Chapter 4: Technical Docs & README Craft',
  'Chapter 5: Git Commits & PR Descriptions',
  'Chapter 6: Game Narrative & Worldbuilding',
  'Chapter 7: NPC Dialogue & Character Voice',
  'Chapter 8: Quest Design & Item Lore',
  'Chapter 9: UI Microcopy & UX Writing',
  'Chapter 10: Bug Reports & Engineering Specs',
  'Chapter 11: Marketing Taglines & Store Hooks',
  'Chapter 12: Active Voice & Crisp Editing',
  'Chapter 13: Markdown Formatting Mastery',
  'Chapter 14: Master Author & Dev-Writer Trials',
  'Chapter 15: Architecture RFCs & Design Docs',
  'Chapter 16: Release Notes & Changelog Craft',
  'Chapter 17: Branching Quest Dialogue Systems',
  'Chapter 18: Interactive Tutorial UX Copy',
  'Chapter 19: Steam & Storefront Conversion Copy',
  'Chapter 20: Pitch Decks & Investor Hooks',
  'Chapter 21: Incident Postmortems & Clarity',
  'Chapter 22: Lore Bibles & Faction Histories',
  'Chapter 23: High-WPM Technical Fluency',
  'Chapter 24: Editorial Precision & Conciseness',
  'Chapter 25: Principal Creative Director Capstone',
];

const TYPING_PHRASES = [
  'Clean architecture turns complex systems into effortless workflows.',
  'Every frame counts when rendering real-time reflections in WebGL.',
  'A crisp verb carries more weight than three weak adjectives.',
  'The ancient citadel hummed beneath the storm clouds of Ashfall.',
  'Refactor small functions early before technical debt compounds.',
  'Players remember how a button feels long after the tutorial ends.',
  'Write docs for the teammate debugging production at midnight.',
  'Blueprints connect gameplay events with visual execution clarity.',
  'Short sentences build tension. Sudden silence seals the moment.',
  'Great microcopy answers the user question before it is asked.',
  'export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));',
  'git commit -m "feat: add customizable learning path roadmap"',
];

const COMPOSE_PROMPTS = [
  {
    genre: 'Git Commit',
    title: 'Conventional Fix Commit',
    prompt: 'Write a concise bug-fix commit message starting with `fix:` (at least 6 words).',
    criteria: [
      { id: 'c1', label: 'Starts with "fix:"', kind: 'startsWith' as const, value: 'fix:' },
      { id: 'c2', label: 'At least 6 words', kind: 'minWords' as const, value: 6 },
    ],
  },
  {
    genre: 'Game Lore',
    title: 'Legendary Item Description',
    prompt: 'Describe a legendary relic in at least 8 words and **bold** its name.',
    criteria: [
      { id: 'c1', label: 'At least 8 words', kind: 'minWords' as const, value: 8 },
      { id: 'c2', label: 'Includes **bold** name', kind: 'containsBold' as const, value: 'true' },
    ],
  },
  {
    genre: 'Tech Docs',
    title: 'Inline API Note',
    prompt: 'Document a helper function in at least 8 words with `inline code` formatting.',
    criteria: [
      { id: 'c1', label: 'At least 8 words', kind: 'minWords' as const, value: 8 },
      { id: 'c2', label: 'Includes `inline code`', kind: 'containsCode' as const, value: 'true' },
    ],
  },
  {
    genre: 'NPC Dialogue',
    title: 'Dramatic One-Liner',
    prompt: 'Write a dramatic NPC line (at least 8 words) with *italic* emphasis.',
    criteria: [
      { id: 'c1', label: 'At least 8 words', kind: 'minWords' as const, value: 8 },
      { id: 'c2', label: 'Includes *italic* tone', kind: 'containsItalic' as const, value: 'true' },
    ],
  },
];

export function generateExtraWritingLessons(): Lesson[] {
  const lessons: Lesson[] = [];

  for (let i = 0; i < 248; i++) {
    const levelNum = i + 3; // writing-3 .. writing-250
    const chapterIdx = Math.min(CHAPTERS.length - 1, Math.floor(i / 10));
    const stageInChapter = (i % 10) + 1;
    const phrase1 = TYPING_PHRASES[i % TYPING_PHRASES.length];
    const phrase2 = TYPING_PHRASES[(i + 5) % TYPING_PHRASES.length];
    const compose = COMPOSE_PROMPTS[i % COMPOSE_PROMPTS.length];
    const idPrefix = `w${levelNum}`;

    const challenges: WritingChallenge[] = [
      {
        id: `${idPrefix}-c1`,
        track: 'writing',
        title: `Typing Sprint #${levelNum}`,
        instruction: 'Type the exact target sentence below with clean accuracy.',
        shortcutTokens: [],
        hint: 'Watch the highlighted cyan cursor and match exact punctuation.',
        xp: 20 + chapterIdx * 2,
        writingConfig: {
          mode: 'typing',
          title: `Speed Drill ${levelNum}`,
          genre: CHAPTERS[chapterIdx].split(': ')[1] ?? 'Writing',
          targetText: phrase1,
        },
        validate: (s) => s.typingComplete,
      },
      {
        id: `${idPrefix}-c2`,
        track: 'writing',
        title: compose.title,
        instruction: compose.prompt,
        shortcutTokens: [],
        hint: 'Complete every item on the green Craft Checklist, then click Submit Writing.',
        xp: 28,
        writingConfig: {
          mode: 'compose',
          title: compose.title,
          genre: compose.genre,
          prompt: compose.prompt,
          criteria: compose.criteria,
        },
        validate: (s) => s.allCriteriaMet && s.submitted,
      },
      {
        id: `${idPrefix}-c3`,
        track: 'writing',
        title: 'Precision Follow-Up Sprint',
        instruction: 'Type this second sentence cleanly to lock in muscle memory.',
        shortcutTokens: [],
        hint: 'Keep your eyes on the target line and maintain steady rhythm.',
        xp: 24,
        writingConfig: {
          mode: 'typing',
          title: `Fluency Sprint ${levelNum}`,
          genre: 'Touch Typing',
          targetText: phrase2,
        },
        validate: (s) => s.typingComplete,
      },
    ];

    lessons.push({
      id: `writing-${levelNum}`,
      track: 'writing',
      unitNumber: chapterIdx + 3,
      unitTitle: CHAPTERS[chapterIdx],
      tier: getLessonTier(levelNum - 1),
      title: `Level ${levelNum}: ${compose.genre} & Flow #${stageInChapter}`,
      subtitle: `${CHAPTERS[chapterIdx]} — Session ${stageInChapter}.`,
      estimatedMinutes: 3,
      challenges,
    });
  }

  return lessons;
}
