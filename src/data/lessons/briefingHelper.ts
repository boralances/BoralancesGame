import type { Lesson, LessonBriefing, LessonConceptItem, TierName } from './types';

export function getLessonTier(levelIndexZeroBased: number): TierName {
  if (levelIndexZeroBased < 50) return 'Foundations';
  if (levelIndexZeroBased < 100) return 'Production';
  if (levelIndexZeroBased < 150) return 'Advanced';
  if (levelIndexZeroBased < 200) return 'Studio Pro';
  return 'Grandmaster';
}

export function getLessonBriefing(lesson: Lesson): LessonBriefing {
  if (lesson.briefing) return lesson.briefing;

  const concepts: LessonConceptItem[] = lesson.challenges.slice(0, 4).map((ch) => ({
    label: ch.title,
    shortcutTokens: ch.shortcutTokens.length > 0 ? ch.shortcutTokens : undefined,
    explanation: ch.hint,
  }));

  const stepsSummary = lesson.challenges.map((ch) => ch.title);

  if (lesson.track === 'blender') {
    return {
      headline: `Master ${lesson.title} in Blender 4.x`,
      whyItMatters:
        'Studio 3D artists rarely click gizmo arrows. Modal keyboard transforms (G/R/S) paired with X/Y/Z axis locking and Edit Mode extrusions keep your eyes locked on silhouette and proportion while tripling modeling speed.',
      stepsSummary,
      concepts,
      proTip:
        'Pressing X, Y, or Z during an active Grab, Rotate, or Scale locks movement to that exact axis — press Left Click or Enter to commit, or Right Click / Esc to cancel cleanly.',
      quiz: {
        question: 'In Blender 4.x, how do you lock a Grab (G) or Scale (S) operation strictly to the vertical Z-axis?',
        options: [
          'Press G or S, then tap Z before moving the mouse and confirming',
          'Hold Alt and drag the viewport background',
          'Right-click twice to freeze all axes',
        ],
        correctIndex: 0,
        explanation:
          'Exactly right — entering modal transform mode (G/R/S) and tapping X, Y, or Z constrains the transform along that glowing axis guideline.',
      },
    };
  }

  if (lesson.track === 'blueprints') {
    return {
      headline: `Architect ${lesson.title} in Unreal Engine 5`,
      whyItMatters:
        'Clean Blueprint graphs separate white Execution flow (when things happen) from colored Data pins (what values are evaluated). Mastering hotkey node spawning (B/S/D + Click) and graph alignment keeps complex gameplay logic readable for your entire team.',
      stepsSummary,
      concepts,
      proTip:
        'Always Compile before Play to catch type mismatches early, and press C around selected nodes to document logic blocks in a resizable UE5 Comment Box.',
      quiz: {
        question: 'What is the fastest way to spawn a Branch node directly at your cursor in UE5 Blueprints?',
        options: [
          'Hold B and Left Click on the empty Blueprint grid',
          'Press Tab and type Branch twice',
          'Double-click Event BeginPlay',
        ],
        correctIndex: 0,
        explanation:
          'Spot on — holding B + Left Click spawns a Branch node right under your cursor (and S + Click spawns Sequence, D + Click spawns Delay).',
      },
    };
  }

  if (lesson.track === 'coding') {
    return {
      headline: `Execute ${lesson.title} at Senior Dev Speed`,
      whyItMatters:
        'High-velocity engineers keep their hands on the home row. Moving lines, toggling comments, deleting dead code, and editing multiple occurrences simultaneously with multi-cursor eliminates thousands of repetitive mouse drags every week.',
      stepsSummary,
      concepts,
      proTip:
        'When refactoring a variable across a function, place your cursor on the identifier and tap Ctrl+D (or ⌘+D) to grab each next match with a live multi-cursor.',
      quiz: {
        question: 'Which VS Code shortcut selects the next matching occurrence of the word under your cursor for multi-cursor editing?',
        options: [
          'Ctrl + D (or ⌘ + D on macOS)',
          'Alt + Up Arrow',
          'Ctrl + / (or ⌘ + /)',
        ],
        correctIndex: 0,
        explanation:
          'Correct! Ctrl+D / ⌘+D adds the next match to your selection so you can edit all occurrences simultaneously.',
      },
    };
  }

  return {
    headline: `Sharpen ${lesson.title} in Writing & Copycraft`,
    whyItMatters:
      'Clear writing is a force multiplier for developers and game creators — from crisp Git commits and API docs to unforgettable boss intros and UI microcopy. Pairing effortless typing accuracy with structured craft checklists builds publish-ready habits.',
    stepsSummary,
    concepts,
    proTip:
      'Focus on rhythm and accuracy first during Typing Sprints, and use Markdown shortcuts (Ctrl/⌘+B for bold, Ctrl/⌘+I for italic, Ctrl/⌘+K for inline code) during Compose challenges.',
    quiz: {
      question: 'What makes technical and game writing immediately clearer to readers?',
      options: [
        'Active verbs, concise structure, and purposeful formatting (**bold**, `code`)',
        'Long passive paragraphs with no visual emphasis',
        'Skipping punctuation to type faster',
      ],
      correctIndex: 0,
      explanation:
        'Exactly — active verbs and clean formatting let readers scan intent in under two seconds.',
    },
  };
}
