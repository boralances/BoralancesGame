'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { ArrowDown, ArrowLeft, ChevronLeft, ChevronRight, CircleAlert, Code2, Cpu, Puzzle, Skull, Workflow } from 'lucide-react';
import { SandboxErrorBoundary } from '@/components/common/SandboxErrorBoundary';
import { HeartsPill } from '@/components/hearts/HeartStatusModal';
import { OutOfHeartsModal } from '@/components/hearts/OutOfHeartsModal';
import { StepCoach } from '@/components/lesson/StepCoach';
import { useReport } from '@/components/lesson/liveFeed';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { SegmentedTabs, type SegmentedItem } from '@/components/ui/SegmentedTabs';
import { StatusCard } from '@/components/ui/Status';
import { routeCues, routePlan } from '@/data/lessons/coachSteps';
import { questAdvice } from '@/data/lessons/liveCoach';
import { getWorld3DLevel, WORLD3D_TOTAL_LEVELS, type WorldAction } from '@/data/world3dLevels';
import { translateBlocks, type CodeLanguage } from '@/engines/world3d/blockProgram';
import { commandLabel } from '@/engines/world3d/commands';
import { exerciseLevel } from '@/engines/world3d/exercises';
import { playKeyClick } from '@/lib/audio';
import { useGameStore, useHydrated, type World3DMode } from '@/store/useGameStore';
import { LevelCommandBar } from './LevelCommandBar';
import { MissionCard } from './MissionCard';
import { PanelSplit, usePanelWidth } from './PanelSplit';
import { ProgramPanel, type ProgramHandle } from './ProgramPanel';
import { RunTimeline, useTransportKeys } from './RunTimeline';
import { TelemetryBar } from './TelemetryBar';
import { useQuestPrograms } from './useQuestPrograms';
import { useQuestRun } from './useQuestRun';
import { VictoryCard } from './VictoryCard';
import { ViewportHud, type SceneLook } from './ViewportHud';

const World3DViewport = dynamic(() => import('@/engines/world3d/World3DViewport').then((m) => m.World3DViewport), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center bg-well"><p className="ui-micro">Loading the 3D world</p></div>,
});

const MODES = [
  { id: 'blocks', label: 'Blocks', icon: <Puzzle aria-hidden="true" /> },
  { id: 'python', label: 'Python', icon: <Code2 aria-hidden="true" /> },
  { id: 'js', label: 'JS', icon: <Cpu aria-hidden="true" /> },
  { id: 'blueprints', label: 'Blueprints', icon: <Workflow aria-hidden="true" /> },
] satisfies Array<SegmentedItem<World3DMode>>;

/** The third exercise's rules forbid these two. */
const MASTERY_BLOCKS: WorldAction[] = ['move', 'safeMove'];
const NOTHING: WorldAction[] = [];

/** Fewest actions per exercise on this level, kept in this browser. */
function useRecords(levelNumber: number) {
  const key = 'quest.records.v1.' + levelNumber;
  const [records, setRecords] = useState<number[]>([]);
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) ?? '[]');
      setRecords(Array.isArray(data) ? data : []);
    } catch {
      setRecords([]);
    }
  }, [key]);
  const record = (exercise: number, actions: number) => {
    const next = records.slice();
    next[exercise] = Math.min(next[exercise] || Infinity, actions);
    setRecords(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* session only */
    }
  };
  return { records, record };
}

export function World3DArena({ levelNumber }: { levelNumber: number }) {
  const [exercise, setExercise] = useState(0);
  const level = useMemo(() => exerciseLevel(getWorld3DLevel(levelNumber), exercise), [levelNumber, exercise]);
  const plan = useMemo(() => routePlan(level, exercise), [level, exercise]);

  const hydrated = useHydrated();
  const storedMode = useGameStore((s) => s.world3dMode);
  const setMode = useGameStore((s) => s.setWorld3dMode);
  const hearts = useGameStore((s) => s.hearts);
  const zenMode = useGameStore((s) => s.zenMode);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const mascotSkin = useGameStore((s) => s.mascotSkin);
  const editorFontSize = useGameStore((s) => s.editorFontSize);
  const mode: World3DMode = hydrated ? storedMode ?? 'blocks' : 'blocks';
  const zen = hydrated && zenMode;
  const sound = !hydrated || soundEnabled;
  const noHearts = hydrated && !zen && hearts === 0;

  const [look, setLook] = useState<{ camera: SceneLook['camera']; mood: SceneLook['mood']; skin?: string }>({ camera: 'iso', mood: 'sunny' });
  const skin = look.skin ?? ((hydrated && mascotSkin) || '🦉');
  const split = usePanelWidth();
  const [gap, setGap] = useState('');
  const panel = useRef<ProgramHandle>(null);
  const { records, record } = useRecords(levelNumber);
  const programs = useQuestPrograms(level, mode);
  const { compiled, signature, blocks, code } = programs;
  const quest = useQuestRun({ level, exercise, compiled, signature, sound, allowed: !noHearts, onWin: (actions) => record(exercise, actions) });
  const { frame, crash, running } = quest;
  useTransportKeys(quest.toggle, () => quest.reset());

  useReport('quest', (_, steps) => {
    const { actions, error } = compiled;
    const off = actions.findIndex((a, i) => a !== plan[i]);
    const observation = error
      ? 'Cannot run this version'
      : off >= 0
        ? `Action ${off + 1} is ${commandLabel(actions[off])}${plan[off] ? ' / Guide uses ' + commandLabel(plan[off]) : ' / Extra action'}`
        : `${actions.length} of ${plan.length} guide actions matched`;
    const advice = { ...questAdvice(level, exercise, mode, compiled, steps), observation };
    if (mode === 'blueprints' && gap) return { ...advice, note: 'A node is disconnected. Drag the highlighted Out pin to the highlighted In pin.', target: gap, wrong: true };
    return advice;
  }, [level, exercise, mode, compiled, plan, gap]);

  const addCommand = (type: WorldAction, count?: number) => {
    playKeyClick(sound, false, 'thock');
    panel.current?.add(type, count);
  };

  const translate = (to: CodeLanguage) => {
    const text = translateBlocks(blocks, to);
    if (!text) return;
    programs.setCode(to, text);
    programs.setTranslated({ language: to, replaced: code[to].trim() && code[to] !== text ? code[to] : '' });
    setMode(to);
  };

  const chooseExercise = (next: number) => {
    if (next === exercise) return;
    if (programs.dirty && !window.confirm('Switch exercise and clear the current programs?')) return;
    setExercise(next);
  };

  const jumpToCommands = useCallback(() => {
    const commands = document.getElementById('level-commands');
    commands?.focus({ preventScroll: true });
    commands?.scrollIntoView({ block: 'start' });
  }, []);

  const { frameIndex, lastFrame, victory } = quest;
  const arrow = 'ui-icon-btn';

  return (
    <div data-workspace className="flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink">
      <header className="ui-workbar">
        <Link href="/world3d" className="ui-icon-btn -ml-1.5" aria-label="Back to 3D World Quest" data-tip="All worlds" data-side="right">
          <ArrowLeft aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="ui-eyebrow truncate">{level.world.name}</p>
          <h1 className="ui-num truncate font-sans text-[15px] font-bold leading-tight">Level {levelNumber} <span className="font-medium text-ink-3">of {WORLD3D_TOTAL_LEVELS}</span></h1>
        </div>
        {level.isBoss && <Badge tone="bad" icon={<Skull aria-hidden="true" />}>Boss</Badge>}
        <nav aria-label="Levels" className="flex items-center gap-1 max-sm:hidden">
          {levelNumber > 1 && <Link href={`/world3d/${levelNumber - 1}`} className={arrow} aria-label="Previous level" data-tip="Previous level"><ChevronLeft aria-hidden="true" /></Link>}
          {levelNumber < WORLD3D_TOTAL_LEVELS && <Link href={`/world3d/${levelNumber + 1}`} className={arrow} aria-label="Next level" data-tip="Next level"><ChevronRight aria-hidden="true" /></Link>}
        </nav>
        <HeartsPill compact />
      </header>

      <main className="quest-layout" style={split.style}>
        <section aria-label="3D view" className="quest-view">
          <div className="relative min-h-0 flex-1">
            <SandboxErrorBoundary label="3D Quest viewport">
              <World3DViewport
                level={level}
                heroX={frame.x}
                heroZ={frame.z}
                heroDir={frame.dir}
                jumping={frame.jumping}
                bridgeActive={frame.bridgeActive}
                won={quest.won}
                bump={!!crash}
                fast={quest.fast}
                collectedSig={frame.collectedKeys.join('|')}
                trailSig={[...quest.trail].join('|')}
                faultSig={crash ? crash.x + ',' + crash.z : ''}
                scanning={quest.looking}
                cameraMode={look.camera}
                heroSkin={skin}
                atmosphereMood={look.mood}
              />
            </SandboxErrorBoundary>
            <ViewportHud
              level={level}
              x={frame.x}
              z={frame.z}
              dir={frame.dir}
              bridgeActive={frame.bridgeActive}
              collected={frame.collectedKeys}
              trail={quest.trail}
              looking={quest.looking}
              look={{ ...look, skin }}
              onLook={(change) => setLook((old) => ({ ...old, ...change }))}
            />
          </div>
          <TelemetryBar
            tone={crash ? 'bad' : quest.stopped ? 'warn' : running || quest.state === 'replaying' ? 'live' : 'idle'}
            message={crash ? crash.title + '.' : quest.message}
            hint={crash ? crash.hint : quest.stopped ? 'Nothing lost. Add the missing steps and run again.' : undefined}
            facts={crash && !zen ? ['-1 heart'] : quest.hasRun ? [`Step ${Math.min(frameIndex, compiled.actions.length)}/${compiled.actions.length}`] : []}
            urgent={!!crash}
          />
        </section>

        <PanelSplit width={split.width} onChange={split.setWidth} />
        <section aria-label="Program" className="quest-panel">
          <MissionCard
            title={level.title}
            exercise={exercise}
            onExercise={chooseExercise}
            disabled={running}
            records={records}
            actions={compiled.actions.length}
            par={level.optimalSteps}
            broken={!!compiled.error}
            gems={frame.collectedKeys.length}
            totalGems={level.gems.length}
          />
          <Button variant="ghost" size="sm" className="self-start lg:hidden" icon={<ArrowDown aria-hidden="true" />} onClick={jumpToCommands}>Jump to commands</Button>
          <StepCoach compact key={`${levelNumber}-${exercise}-${mode}`} track="quest" steps={routeCues(level, exercise, mode)} brief={level.conceptTip} />
          <SegmentedTabs label="Programming mode" stretch size="lg" className="quest-modes shrink-0" value={mode} onChange={setMode} items={MODES.map((m) => ({ ...m, disabled: running }))} />
          <LevelCommandBar
            disabled={running}
            plan={plan}
            actions={compiled.error ? [] : compiled.actions}
            onAdd={addCommand}
            onRepeat={mode === 'python' || mode === 'js' ? (type) => addCommand(type, 2) : undefined}
          />
          {quest.problem && (
            <StatusCard role="alert" tone="bad" className="shrink-0" icon={<CircleAlert aria-hidden="true" />}>{quest.problem.text}</StatusCard>
          )}
          <ProgramPanel
            handle={panel}
            mode={mode}
            programs={programs}
            running={running}
            highlight={quest.highlight}
            failed={!!crash}
            graphKey={levelNumber + '-' + exercise}
            problem={quest.problem}
            plan={plan}
            blocked={exercise === 2 ? MASTERY_BLOCKS : NOTHING}
            fontSize={hydrated ? editorFontSize : 15}
            onRun={quest.toggle}
            onTranslate={translate}
            onGap={setGap}
          />
        </section>

        <RunTimeline
          last={lastFrame}
          index={frameIndex}
          state={quest.state}
          fast={quest.fast}
          runLabel="Run code"
          canRun
          canStep={quest.state === 'ready' || quest.state === 'paused'}
          stepLabel={quest.finishing ? 'Finish' : 'Step'}
          onRun={quest.toggle}
          onStep={quest.step}
          onReset={() => quest.reset()}
          onSeek={quest.seek}
          onSpeed={() => quest.setFast((v) => !v)}
          onReplay={quest.hasRun && quest.state === 'ready' ? quest.replay : undefined}
          onResults={victory && quest.state === 'ready' ? () => { quest.seek(lastFrame); quest.setVictoryOpen(true); } : undefined}
        />
      </main>

      {victory && quest.victoryOpen && (
        <VictoryCard
          victory={victory}
          levelNumber={levelNumber}
          boss={level.isBoss}
          exercise={exercise}
          onClose={() => quest.setVictoryOpen(false)}
          onReplay={quest.replay}
          onExercise={setExercise}
        />
      )}
      <OutOfHeartsModal open={noHearts && !victory} contextLabel="3D World Quest" onExitHref="/world3d" />
    </div>
  );
}
