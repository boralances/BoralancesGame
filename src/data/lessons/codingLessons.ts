import type { Lesson } from './types';

export const CODING_LESSONS: Lesson[] = [
  {
    id: 'code-1',
    track: 'coding',
    unitNumber: 1,
    unitTitle: 'Unit 1: Surgical Line Editing (TypeScript)',
    title: 'Move, Duplicate, Comment & Delete',
    subtitle: 'Edit real TypeScript buffers at lightning speed using native VS Code shortcuts.',
    estimatedMinutes: 4,
    challenges: [
      {
        id: 'c1-c1',
        track: 'coding',
        title: 'Move a Misplaced Line Up',
        instruction: 'Use Alt + Up Arrow to move `const speed = 12;` above `const velocity = speed * 2;`.',
        shortcutTokens: ['Alt', 'Up'],
        hint: 'Your cursor is already on line 3. Press Alt + ↑ once to swap it up to line 2.',
        xp: 20,
        initialFile: {
          filename: 'movement.ts',
          language: 'typescript',
          initialCursorLine: 3,
          initialCursorColumn: 3,
          code: `export function calcVelocity() {
  const velocity = speed * 2;
  const speed = 12;
  return velocity;
}`,
        },
        validate: (s) => {
          const speedIdx = s.lines.findIndex((l) => l.includes('const speed = 12;'));
          const velIdx = s.lines.findIndex((l) => l.includes('const velocity = speed * 2;'));
          return speedIdx !== -1 && velIdx !== -1 && speedIdx < velIdx;
        },
      },
      {
        id: 'c1-c2',
        track: 'coding',
        title: 'Move a Line Down Below Setup',
        instruction: 'Use Alt + Down Arrow to move `startGame();` below `loadAssets();`.',
        shortcutTokens: ['Alt', 'Down'],
        hint: 'Press Alt + ↓ to push line 2 down below line 3.',
        xp: 20,
        initialFile: {
          filename: 'boot.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: `export function init() {
  startGame();
  loadAssets();
}`,
        },
        validate: (s) => {
          const startIdx = s.lines.findIndex((l) => l.includes('startGame();'));
          const loadIdx = s.lines.findIndex((l) => l.includes('loadAssets();'));
          return startIdx !== -1 && loadIdx !== -1 && startIdx > loadIdx;
        },
      },
      {
        id: 'c1-c3',
        track: 'coding',
        title: 'Duplicate a Config Line Down',
        instruction: 'Use Shift + Alt + Down Arrow to duplicate the `"jump"` keybinding line.',
        shortcutTokens: ['Shift', 'Alt', 'Down'],
        hint: 'Press Shift + Alt + ↓ to clone line 2 onto line 3.',
        xp: 25,
        initialFile: {
          filename: 'controls.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: `export const actions = [
  'jump',
];`,
        },
        validate: (s) => s.lines.filter((l) => l.includes("'jump'")).length >= 2,
      },
      {
        id: 'c1-c4',
        track: 'coding',
        title: 'Comment Out a Debug Log',
        instruction: 'Use Mod + / to toggle a line comment on the noisy `console.log` line.',
        shortcutTokens: ['Mod', '/'],
        hint: 'Press Ctrl + / (Windows/Linux) or ⌘ + / (macOS) on line 3.',
        xp: 20,
        initialFile: {
          filename: 'combat.ts',
          language: 'typescript',
          initialCursorLine: 3,
          initialCursorColumn: 3,
          code: `export function hitEnemy(dmg: number) {
  const finalDmg = dmg * 1.5;
  console.log('DEBUG HIT:', finalDmg);
  return finalDmg;
}`,
        },
        validate: (s) =>
          s.lines.some((l) => l.trim().startsWith('//') && l.includes('console.log')),
      },
      {
        id: 'c1-c5',
        track: 'coding',
        title: 'Uncomment Critical Game Logic',
        instruction: 'Use Mod + / to uncomment `applyDamage(enemy, 25);` so combat works again.',
        shortcutTokens: ['Mod', '/'],
        hint: 'Press Ctrl + / (or ⌘ + /) on line 2 to remove the `//` comment.',
        xp: 20,
        initialFile: {
          filename: 'damage.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: `export function onHit(enemy: string) {
  // applyDamage(enemy, 25);
  playHitSound();
}`,
        },
        validate: (s) =>
          s.lines.some(
            (l) => l.includes('applyDamage(enemy, 25);') && !l.trim().startsWith('//')
          ),
      },
      {
        id: 'c1-c6',
        track: 'coding',
        title: 'Delete a Dead Line Cleanly',
        instruction: 'Use Mod + Shift + K to delete the obsolete `const deprecatedFlag = true;` line.',
        shortcutTokens: ['Mod', 'Shift', 'K'],
        hint: 'Press Ctrl + Shift + K (or ⌘ + Shift + K) to remove the entire line.',
        xp: 25,
        initialFile: {
          filename: 'flags.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: `export function getConfig() {
  const deprecatedFlag = true;
  return { vsync: true };
}`,
        },
        validate: (s) => !s.code.includes('deprecatedFlag'),
      },
    ],
  },
  {
    id: 'code-2',
    track: 'coding',
    unitNumber: 2,
    unitTitle: 'Unit 2: Multi-Cursor & Unreal C++ Refactoring',
    title: 'Multi-Cursor & C++ Speed',
    subtitle: 'Grab multiple cursors with Mod+D and refactor Unreal Engine C++ headers.',
    estimatedMinutes: 5,
    challenges: [
      {
        id: 'c2-c1',
        track: 'coding',
        title: 'Select Next Occurrence',
        instruction: 'Press Mod + D twice (first selects `playerSpeed`, second adds the next match) to hold 2 cursors.',
        shortcutTokens: ['Mod', 'D'],
        hint: 'Your cursor is on `playerSpeed`. Press Ctrl+D (or ⌘+D) to select it, then press again for the next match.',
        xp: 25,
        initialFile: {
          filename: 'sprint.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 10,
          code: `export function boost() {
  let playerSpeed = 300;
  playerSpeed += 150;
  return playerSpeed;
}`,
        },
        validate: (s) => s.selections.length >= 2,
      },
      {
        id: 'c2-c2',
        track: 'coding',
        title: 'Triple Multi-Cursor Lock',
        instruction: 'Press Mod + D repeatedly on `score` until all 3 occurrences are selected simultaneously.',
        shortcutTokens: ['Mod', 'D'],
        hint: 'Press Ctrl+D (or ⌘+D) until the bottom status bar shows "3 cursors active".',
        xp: 30,
        initialFile: {
          filename: 'scoreboard.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 9,
          code: `export function addCombo() {
  let score = 100;
  score = score * 2;
  return score;
}`,
        },
        validate: (s) => s.selections.length >= 3,
      },
      {
        id: 'c2-c3',
        track: 'coding',
        title: 'Batch Rename with Multi-Cursor',
        instruction: 'Use Mod + D (or Mod + Shift + L) to select all 3 `tmpVal` occurrences and type `health` to rename them together.',
        shortcutTokens: ['Mod', 'D'],
        hint: 'Select all 3 `tmpVal` words with Ctrl+D / ⌘+D, then type `health`.',
        xp: 35,
        initialFile: {
          filename: 'stats.ts',
          language: 'typescript',
          initialCursorLine: 2,
          initialCursorColumn: 9,
          code: `export function heal() {
  let tmpVal = 80;
  tmpVal += 20;
  return tmpVal;
}`,
        },
        validate: (s) => {
          const noOld = !s.code.includes('tmpVal');
          const matches = s.code.match(/\bhealth\b/g) ?? [];
          return noOld && matches.length >= 3;
        },
      },
      {
        id: 'c2-c4',
        track: 'coding',
        title: 'Silence an Unreal C++ UE_LOG',
        instruction: 'Use Mod + / to comment out the verbose `UE_LOG(...)` line inside `Tick`.',
        shortcutTokens: ['Mod', '/'],
        hint: 'Press Ctrl + / (or ⌘ + /) on line 3.',
        xp: 20,
        initialFile: {
          filename: 'HeroCharacter.cpp',
          language: 'cpp',
          initialCursorLine: 3,
          initialCursorColumn: 3,
          code: `void AHeroCharacter::Tick(float DeltaTime) {
  Super::Tick(DeltaTime);
  UE_LOG(LogTemp, Warning, TEXT("Debug tick"));
}`,
        },
        validate: (s) =>
          s.lines.some((l) => l.trim().startsWith('//') && l.includes('UE_LOG')),
      },
      {
        id: 'c2-c5',
        track: 'coding',
        title: 'Duplicate a UPROPERTY Field',
        instruction: 'Use Shift + Alt + Down Arrow to duplicate the `UPROPERTY` float line in Unreal C++.',
        shortcutTokens: ['Shift', 'Alt', 'Down'],
        hint: 'Press Shift + Alt + ↓ on line 2.',
        xp: 25,
        initialFile: {
          filename: 'HeroCharacter.h',
          language: 'cpp',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: `class AHeroCharacter : public ACharacter {
  UPROPERTY(EditAnywhere) float MaxHealth = 100.f;
};`,
        },
        validate: (s) =>
          s.lines.filter((l) => l.includes('UPROPERTY(EditAnywhere) float MaxHealth')).length >= 2,
      },
      {
        id: 'c2-c6',
        track: 'coding',
        title: 'Delete Unused C++ Variable',
        instruction: 'Use Mod + Shift + K to delete the unused `int32 OldAmmo = 0;` line.',
        shortcutTokens: ['Mod', 'Shift', 'K'],
        hint: 'Press Ctrl + Shift + K (or ⌘ + Shift + K) on line 2.',
        xp: 25,
        initialFile: {
          filename: 'Weapon.cpp',
          language: 'cpp',
          initialCursorLine: 2,
          initialCursorColumn: 3,
          code: `void AWeapon::Reload() {
  int32 OldAmmo = 0;
  CurrentAmmo = MaxAmmo;
}`,
        },
        validate: (s) => !s.code.includes('OldAmmo'),
      },
    ],
  },
];
