'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AIM_KINDS, AIM_SECONDS, aimReward, aimStats, isAimHit, nextTarget, type AimRun, type AimTarget } from '@/lib/aim';
import { playGizmoGrab, playLessonComplete, playPinHover } from '@/lib/audio';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useGameStore, useHydrated } from '@/store/useGameStore';
import { StatStrip } from './StatStrip';

const AXIS_COLORS = ['#f87171', '#4ade80', '#60a5fa'];
const PIN_COLORS = ['#ffffff', '#22c55e', '#eab308'];
const POP_MS = 140;
const RECORD = 'aim-hits-per-second';

type Phase = 'ready' | 'running' | 'done';

export function AimTrainer() {
  const hydrated = useHydrated();
  const reducedMotion = useReducedMotion();
  const sound = useGameStore((s) => s.soundEnabled);
  const saved = useGameStore((s) => s.practiceRecords[RECORD]);
  const recordPractice = useGameStore((s) => s.recordPractice);
  const best = hydrated ? saved ?? 0 : 0;

  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<{ startedAt: number; target: AimTarget; run: AimRun; mark: { x: number; y: number; at: number; hit: boolean } | null } | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [view, setView] = useState({ run: { hits: 0, misses: 0, reactionMs: 0 } as AimRun, seconds: 0 });
  const [reward, setReward] = useState<{ xp: number; gems: number; best: boolean } | null>(null);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const colors = getComputedStyle(el);
    let frame = 0;
    let shownAt = 0;
    let finished = false;
    function finish(run: AimRun) {
      finished = true;
      const { xp, gems } = aimReward(run);
      const rate = aimStats(run, AIM_SECONDS).hitsPerSecond;
      setReward({ xp, gems, best: rate > best });
      recordPractice(xp, gems, { key: RECORD, value: rate });
      playLessonComplete(sound);
      setView({ run: { ...run }, seconds: AIM_SECONDS });
      setPhase('done');
    }
    function draw(now: number) {
      const width = el.clientWidth;
      const height = el.clientHeight;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      if (el.width !== Math.round(width * ratio) || el.height !== Math.round(height * ratio)) {
        el.width = Math.round(width * ratio);
        el.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawGrid(ctx, colors, width, height);
      const g = game.current;
      if (phase === 'running' && g) {
        const elapsed = (now - g.startedAt) / 1000;
        if (elapsed >= AIM_SECONDS && !finished) return finish(g.run);
        const pop = reducedMotion ? 1 : Math.min(1, 0.4 + ((now - g.target.bornAt) / POP_MS) * 0.6);
        drawTarget(ctx, colors.backgroundColor, g.target, g.target.x * width, g.target.y * height, Math.max(0.4, pop));
        if (g.mark && now - g.mark.at < 260) drawMark(ctx, g.mark, reducedMotion ? 0.5 : (now - g.mark.at) / 260);
        if (now - shownAt > 100) {
          shownAt = now;
          setView({ run: { ...g.run }, seconds: elapsed });
        }
      }
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
    // `best` changes when a run is saved and must not restart the loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, reducedMotion, sound, recordPractice]);

  function start() {
    const now = performance.now();
    game.current = { startedAt: now, target: nextTarget(now), run: { hits: 0, misses: 0, reactionMs: 0 }, mark: null };
    setView({ run: game.current.run, seconds: 0 });
    setReward(null);
    setPhase('running');
  }

  function aim(e: React.PointerEvent<HTMLCanvasElement>) {
    const g = game.current;
    if (phase !== 'running' || !g || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    const now = performance.now();
    const hit = isAimHit(g.target, x, y, box.width, box.height);
    g.mark = { x, y, at: now, hit };
    if (!hit) {
      g.run.misses++;
      return;
    }
    g.run.hits++;
    g.run.reactionMs += now - g.target.bornAt;
    if (g.target.kind === 'pin') playPinHover(sound);
    else playGizmoGrab(sound);
    g.target = nextTarget(now, g.target);
  }

  const stats = aimStats(view.run, view.seconds);
  const played = phase !== 'ready';

  return (
    <div className="space-y-5">
      <StatStrip stats={[
        { label: 'Time left', value: Math.max(0, AIM_SECONDS - view.seconds).toFixed(1), unit: 's' },
        { label: 'Hits/sec', value: played ? stats.hitsPerSecond.toFixed(2) : '–' },
        { label: 'Accuracy', value: played ? `${Math.round(stats.accuracy)}%` : '–' },
        { label: 'Avg reaction', value: view.run.hits ? Math.round(stats.reactionMs) : '–', unit: 'ms' },
      ]} />
      <div className="ui-card ui-modal relative overflow-hidden">
        {/* The canvas draws its grid with this text colour and fills pins with this background. */}
        <canvas
          ref={canvas}
          aria-label="Aim pad. Click each target as it appears."
          onPointerDown={aim}
          onContextMenu={(e) => e.preventDefault()}
          className={`block h-[min(60dvh,460px)] w-full touch-none bg-well text-line-subtle ${phase === 'running' ? 'cursor-crosshair' : ''}`}
        />
        {phase !== 'running' && (
          <div role={phase === 'done' ? 'status' : undefined} className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-5 text-center">
            {phase === 'done' ? (
              <>
                <span className="ui-eyebrow">{AIM_SECONDS}s round finished</span>
                <h2 className="ui-display">{reward?.best ? 'New personal best' : `${view.run.hits} ${view.run.hits === 1 ? 'target' : 'targets'} hit`}</h2>
                <p className="ui-body tabular-nums">
                  {reward?.best && `${view.run.hits} ${view.run.hits === 1 ? 'hit' : 'hits'}, `}{view.run.misses} {view.run.misses === 1 ? 'miss' : 'misses'}
                  {!!reward?.xp && `, +${reward.xp} XP`}
                  {!!reward?.gems && `, +${reward.gems} ${reward.gems === 1 ? 'gem' : 'gems'}`}
                </p>
              </>
            ) : (
              <>
                <h2 className="ui-display">Hit the small targets</h2>
                <p className="ui-body max-w-md">Click gizmo handles, vertices and Blueprint pins as they appear. You have {AIM_SECONDS} seconds.</p>
              </>
            )}
            <Button variant="primary" size="lg" className="mt-3" icon={phase === 'done' ? <RotateCcw aria-hidden="true" /> : <Crosshair aria-hidden="true" />} onClick={start}>
              {phase === 'done' ? 'Play again' : 'Start'}
            </Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-ink-3">
        <span>Targets: {AIM_KINDS.map((k) => k.label).join(', ')}</span>
        <span>Personal best: <strong className="ui-num text-ink">{best.toFixed(2)}</strong> hits/sec</span>
      </div>
    </div>
  );
}

function drawGrid(ctx: CanvasRenderingContext2D, colors: CSSStyleDeclaration, width: number, height: number) {
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = 1;
  ctx.strokeStyle = colors.color;
  ctx.beginPath();
  for (let x = 0.5; x < width; x += 32) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0.5; y < height; y += 32) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();
}

function drawTarget(ctx: CanvasRenderingContext2D, background: string, target: AimTarget, x: number, y: number, scale: number) {
  const r = target.radius * scale;
  ctx.lineCap = 'round';
  if (target.kind === 'gizmo') {
    // The arrow points along its axis and the handle at the tip is the part to click.
    const color = AXIS_COLORS[target.variant];
    const angle = [0, -Math.PI / 2, Math.PI * 0.75][target.variant];
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - dx * 64 * scale, y - dy * 64 * scale);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + dx * r, y + dy * r);
    ctx.lineTo(x - dy * r * 0.8 - dx * r * 0.6, y + dx * r * 0.8 - dy * r * 0.6);
    ctx.lineTo(x + dy * r * 0.8 - dx * r * 0.6, y - dx * r * 0.8 - dy * r * 0.6);
    ctx.closePath();
    ctx.fill();
  } else if (target.kind === 'vertex') {
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [ex, ey] of [[-46, 18], [40, 26], [6, -48]]) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + ex * scale, y + ey * scale);
    }
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.strokeStyle = '#fff7ed';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const color = PIN_COLORS[target.variant];
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 40 * scale, y, x + 34 * scale, y + 26 * scale, x + 74 * scale, y + 26 * scale);
    ctx.stroke();
    ctx.fillStyle = background;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMark(ctx: CanvasRenderingContext2D, mark: { x: number; y: number; hit: boolean }, age: number) {
  ctx.globalAlpha = 1 - age;
  ctx.strokeStyle = mark.hit ? '#5eead4' : '#fb7185';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (mark.hit) ctx.arc(mark.x, mark.y, 10 + age * 24, 0, Math.PI * 2);
  else {
    ctx.moveTo(mark.x - 7, mark.y - 7);
    ctx.lineTo(mark.x + 7, mark.y + 7);
    ctx.moveTo(mark.x + 7, mark.y - 7);
    ctx.lineTo(mark.x - 7, mark.y + 7);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
}
