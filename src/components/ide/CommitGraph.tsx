import React, { useMemo } from 'react';
import { currentBranch, graphRows, headId, labelsOf, short, type Repo } from '@/components/ide/virtualGit';

const ROW = 28;
const LANE = 18;
const LEFT = 16;
const COLORS = ['#66e2bd', '#7dd3fc', '#fdba74', '#f9a8d4', '#c4b5fd', '#fde047'];
/** Width of one monospace letter at 12px. */
const LETTER = 7.3;

const colorOf = (lane: number) => COLORS[lane % COLORS.length];

/** Newest commit on top. Every column is a line of work, and lines meet where branches split or merge. */
export function CommitGraph({ repo }: { repo: Repo | null }) {
  const rows = useMemo(() => {
    if (!repo) return [];
    const head = headId(repo);
    return graphRows(repo, [...repo.branches.values(), ...(head ? [head] : [])], repo.branches.get('main'));
  }, [repo]);
  if (!repo || !rows.length) {
    return <p className="p-3 text-ink-2">{repo ? 'No commits yet. The graph grows with every commit.' : 'No repository yet. Type "git init" to start one.'}</p>;
  }
  const at = new Map(rows.map((row, i) => [row.commit.id, { lane: row.lane, y: i * ROW + ROW / 2 }]));
  const lanes = Math.max(...rows.flatMap((row) => [row.lane, ...row.links.map((link) => link.via)])) + 1;
  const x = (lane: number) => LEFT + lane * LANE;
  const textStart = x(lanes) + 2;
  const current = currentBranch(repo);
  const head = headId(repo);

  const drawn = rows.map((row, i) => {
    let left = textStart + LETTER * 8;
    const pills = labelsOf(repo, row.commit.id).map((label) => {
      const text = label.length > 32 ? label.slice(0, 31) + '…' : label;
      const width = text.length * LETTER + 14;
      const pill = { text, width, left, head: label === 'HEAD' || label.startsWith('HEAD ->') };
      left += width + 6;
      return pill;
    });
    const title = row.commit.message.split('\n')[0];
    const message = title.length > 60 ? title.slice(0, 59) + '…' : title;
    return { ...row, y: i * ROW + ROW / 2, pills, message, messageLeft: left, end: left + message.length * LETTER + 12 };
  });
  const width = Math.ceil(Math.max(...drawn.map((row) => row.end)));
  const height = rows.length * ROW;

  return (
    <>
      <svg data-commit-graph="" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="block font-mono" style={{ fontSize: 12, maxWidth: 'none' }}>
        {drawn.flatMap((row) =>
          row.links.map(({ to, via }) => {
            const parent = at.get(to)!;
            const [startX, viaX, endX] = [x(row.lane), x(via), x(parent.lane)];
            const turn = Math.min(row.y + ROW, parent.y);
            const back = Math.max(turn, parent.y - ROW);
            const bend = (fromX: number, fromY: number, toX: number, toY: number) =>
              fromX === toX ? `L${toX} ${toY}` : `C${fromX} ${(fromY + toY) / 2} ${toX} ${(fromY + toY) / 2} ${toX} ${toY}`;
            const near = parent.y - row.y <= ROW;
            const path = near
              ? `M${startX} ${row.y}${bend(startX, row.y, endX, parent.y)}`
              : `M${startX} ${row.y}${bend(startX, row.y, viaX, turn)}L${viaX} ${back}${bend(viaX, back, endX, parent.y)}`;
            return <path key={row.commit.id + to} data-edge={row.links.length > 1 ? 'merge' : 'line'} d={path} fill="none" stroke={colorOf(via)} strokeWidth="2" />;
          })
        )}
        {drawn.map((row) => (
          <g key={row.commit.id} data-commit={short(row.commit.id)}>
            <circle cx={x(row.lane)} cy={row.y} r={row.commit.id === head ? 6 : 4.5} fill={row.commit.parents.length > 1 ? 'var(--surface-well)' : colorOf(row.lane)} stroke={row.commit.id === head ? 'var(--ink)' : colorOf(row.lane)} strokeWidth="2" />
            <text x={textStart} y={row.y + 4} fill="var(--ink-3)">{short(row.commit.id)}</text>
            {row.pills.map((pill) => (
              <g key={pill.text}>
                <rect x={pill.left} y={row.y - 9} width={pill.width} height="18" rx="5" fill={pill.head ? 'var(--accent)' : 'var(--surface-3)'} />
                <text x={pill.left + 7} y={row.y + 4} fill={pill.head ? 'var(--accent-ink)' : 'var(--ink)'} fontWeight={pill.head ? 700 : 400}>{pill.text}</text>
              </g>
            ))}
            <text x={row.messageLeft} y={row.y + 4} fill="var(--ink)">{row.message}</text>
          </g>
        ))}
      </svg>
      <ol className="sr-only" aria-label={`Commit history, newest first. ${current ? `You are on ${current}.` : 'HEAD is detached.'}`}>
        {rows.map(({ commit }) => {
          const labels = labelsOf(repo, commit.id);
          return (
            <li key={commit.id}>
              {short(commit.id)}, {commit.message.split('\n')[0]}
              {labels.length > 0 && `, at ${labels.join(', ')}`}
              {commit.parents.length > 1 ? `, merges ${commit.parents.map(short).join(' and ')}` : commit.parents.length ? `, after ${short(commit.parents[0])}` : ', first commit'}
            </li>
          );
        })}
      </ol>
    </>
  );
}
