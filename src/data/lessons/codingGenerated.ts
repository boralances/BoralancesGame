import type { CodingChallenge, Lesson } from './types';
import { getLessonTier } from './briefingHelper';

const CHAPTERS = [
  'Chapter 1: Line Reordering Drills (TS)',
  'Chapter 2: Instant Line Duplication (TS)',
  'Chapter 3: Comment & Debug Control (TS)',
  'Chapter 4: Surgical Line Deletion (TS)',
  'Chapter 5: Multi-Cursor Selection (Mod+D)',
  'Chapter 6: Multi-Cursor Batch Refactors',
  'Chapter 7: Unreal C++ Header Mastery',
  'Chapter 8: Unreal C++ Gameplay Logic',
  'Chapter 9: React & Next.js Component Speed',
  'Chapter 10: Master VS Code Speedrun Trials',
  'Chapter 11: TypeScript Generics & Async Edits',
  'Chapter 12: Shader & Math Pipeline Refactors',
  'Chapter 13: Unreal C++ Components & Delegates',
  'Chapter 14: Grandmaster Full-File Refactors',
  'Chapter 15: Strict TypeScript API Contracts',
  'Chapter 16: Async & Promise Pipeline Speed',
  'Chapter 17: Custom React Hooks Refactoring',
  'Chapter 18: WebGL & Three.js Math Helpers',
  'Chapter 19: Unreal C++ Subsystems & Managers',
  'Chapter 20: Unreal C++ Replication Snippets',
  'Chapter 21: Performance-Critical Loops',
  'Chapter 22: State Machine Cleanups',
  'Chapter 23: Zero-Mouse PR Review Fixes',
  'Chapter 24: Senior Staff Speedrun Drills',
  'Chapter 25: Principal Engineer Capstone',
];

const IDENTIFIERS = [
  { varName: 'dashSpeed', renameTo: 'sprintSpeed', file: 'dash.ts' },
  { varName: 'shieldHp', renameTo: 'armorHp', file: 'shield.ts' },
  { varName: 'jumpForce', renameTo: 'boostForce', file: 'jump.ts' },
  { varName: 'ammoCount', renameTo: 'clipCount', file: 'weapon.ts' },
  { varName: 'comboScore', renameTo: 'totalScore', file: 'combo.ts' },
  { varName: 'critChance', renameTo: 'hitChance', file: 'combat.ts' },
  { varName: 'manaPool', renameTo: 'energyPool', file: 'magic.ts' },
  { varName: 'spawnRate', renameTo: 'waveRate', file: 'spawner.ts' },
  { varName: 'cameraFov', renameTo: 'zoomFov', file: 'camera.ts' },
  { varName: 'xpReward', renameTo: 'bonusXp', file: 'rewards.ts' },
];

export function generateExtraCodingLessons(): Lesson[] {
  const lessons: Lesson[] = [];

  for (let i = 0; i < 248; i++) {
    const levelNum = i + 3; // code-3 .. code-250
    const chapterIdx = Math.min(CHAPTERS.length - 1, Math.floor(i / 10));
    const stageInChapter = (i % 10) + 1;
    const item = IDENTIFIERS[i % IDENTIFIERS.length];
    const idPrefix = `c${levelNum}`;
    const isCpp = chapterIdx === 6 || chapterIdx === 7;

    const challenges: CodingChallenge[] = [
      // Challenge 1: Move line up
      {
        id: `${idPrefix}-c1`,
        track: 'coding',
        title: `Reorder ${item.varName} Declaration`,
        instruction: `Use Alt + Up Arrow to move \`const ${item.varName} = 100;\` above its usage.`,
        shortcutTokens: ['Alt', 'Up'],
        hint: 'Press Alt + ↑ on line 3 to move the declaration above line 2.',
        xp: 20 + chapterIdx * 2,
        initialFile: {
          filename: isCpp ? `Level${levelNum}.cpp` : item.file,
          language: isCpp ? 'cpp' : 'typescript',
          initialCursorLine: 3,
          initialCursorColumn: 3,
          code: isCpp
            ? `void UpdateSystem${levelNum}() {
  float Result = ${item.varName} * 2.f;
  const float ${item.varName} = 100.f;
}`
            : `export function updateLevel${levelNum}() {
  const result = ${item.varName} * 2;
  const ${item.varName} = 100;
  return result;
}`,
        },
        validate: (s) => {
          const declIdx = s.lines.findIndex((l) => l.includes(`const`) && l.includes(item.varName));
          const useIdx = s.lines.findIndex((l) => l.includes('* 2'));
          return declIdx !== -1 && useIdx !== -1 && declIdx < useIdx;
        },
      },
      // Challenge 2: Toggle Comment
      {
        id: `${idPrefix}-c2`,
        track: 'coding',
        title: isCpp ? 'Silence UE_LOG Statement' : 'Comment Out Debug Log',
        instruction: `Use Mod + / to comment out the debug log line.`,
        shortcutTokens: ['Mod', '/'],
        hint: 'Press Ctrl + / (Windows/Linux) or ⌘ + / (macOS) on line 2.',
        xp: 22,
        initialFile: {
          filename: isCpp ? `Actor${levelNum}.cpp` : `debug_${item.file}`,
          language: isCpp ? 'cpp' : 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: isCpp
            ? `void AHero::Tick(float DeltaTime) {
  UE_LOG(LogTemp, Log, TEXT("${item.varName} tick"));
  Super::Tick(DeltaTime);
}`
            : `export function logState() {
  console.log('${item.varName}:', 100);
  return true;
}`,
        },
        validate: (s) =>
          s.lines.some(
            (l) =>
              l.trim().startsWith('//') &&
              (l.includes('console.log') || l.includes('UE_LOG'))
          ),
      },
      // Challenge 3: Duplicate Line
      {
        id: `${idPrefix}-c3`,
        track: 'coding',
        title: isCpp ? 'Duplicate UPROPERTY Field' : 'Duplicate Config Entry',
        instruction: 'Use Shift + Alt + Down Arrow to duplicate line 2.',
        shortcutTokens: ['Shift', 'Alt', 'Down'],
        hint: 'Press Shift + Alt + ↓ to clone line 2 directly below it.',
        xp: 25,
        initialFile: {
          filename: isCpp ? `Stats${levelNum}.h` : `config_${item.file}`,
          language: isCpp ? 'cpp' : 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: isCpp
            ? `struct FHeroStats${levelNum} {
  UPROPERTY(EditAnywhere) float ${item.varName} = 100.f;
};`
            : `export const tags${levelNum} = [
  '${item.varName}',
];`,
        },
        validate: (s) => s.lines.filter((l) => l.includes(item.varName)).length >= 2,
      },
      // Challenge 4: Multi-Cursor or Delete Line
      chapterIdx === 4 || chapterIdx === 5
        ? {
            id: `${idPrefix}-c4`,
            track: 'coding',
            title: `Multi-Cursor Select \`${item.varName}\``,
            instruction: `Press Mod + D twice on \`${item.varName}\` to hold 2 simultaneous cursors.`,
            shortcutTokens: ['Mod', 'D'],
            hint: 'Press Ctrl + D (or ⌘ + D) twice until 2 cursors are active.',
            xp: 30,
            initialFile: {
              filename: item.file,
              language: 'typescript',
              initialCursorLine: 2,
              initialCursorColumn: 9,
              code: `export function tune() {
  let ${item.varName} = 50;
  ${item.varName} += 25;
  return ${item.varName};
}`,
            },
            validate: (s) => s.selections.length >= 2,
          }
        : {
            id: `${idPrefix}-c4`,
            track: 'coding',
            title: 'Delete Obsolete Line (Mod+Shift+K)',
            instruction: `Use Mod + Shift + K to delete the unused \`legacy_${item.varName}\` line.`,
            shortcutTokens: ['Mod', 'Shift', 'K'],
            hint: 'Press Ctrl + Shift + K (or ⌘ + Shift + K) on line 2.',
            xp: 25,
            initialFile: {
              filename: isCpp ? `Cleanup${levelNum}.cpp` : item.file,
              language: isCpp ? 'cpp' : 'typescript',
              initialCursorLine: 2,
              initialCursorColumn: 3,
              code: isCpp
                ? `void Cleanup${levelNum}() {
  int32 legacy_${item.varName} = 0;
  ResetState();
}`
                : `export function cleanup${levelNum}() {
  const legacy_${item.varName} = 0;
  return true;
}`,
            },
            validate: (s) => !s.code.includes(`legacy_${item.varName}`),
          },
    ];

    lessons.push({
      id: `code-${levelNum}`,
      track: 'coding',
      unitNumber: chapterIdx + 3,
      unitTitle: CHAPTERS[chapterIdx],
      tier: getLessonTier(levelNum - 1),
      title: `Level ${levelNum}: ${isCpp ? 'C++' : 'TS'} ${item.varName} #${stageInChapter}`,
      subtitle: `${CHAPTERS[chapterIdx]} — Drill ${stageInChapter} of 10.`,
      estimatedMinutes: 3,
      challenges,
    });
  }

  return lessons;
}
