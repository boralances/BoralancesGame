import React, { useEffect, useRef, useState } from 'react';
import { Check, Circle, CircleCheck, GitBranch, Lightbulb, ListChecks, RotateCcw } from 'lucide-react';
import { CommitGraph } from '@/components/ide/CommitGraph';
import { MISSIONS } from '@/components/ide/gitMissions';
import { FREE_PRACTICE, promptOf, type Git, type TerminalLine } from '@/components/ide/useGit';
import { completeLine, type Tone } from '@/components/ide/virtualGit';

const TONES: Record<Tone, string> = {
  plain: 'text-slate-200',
  error: 'text-rose-300',
  add: 'text-emerald-300',
  remove: 'text-rose-300',
  hunk: 'text-cyan-300',
  strong: 'font-bold text-white',
  note: 'text-amber-200',
};
const PROJECT = 'project';

const Line = React.memo(function Line({ line }: { line: TerminalLine }) {
  if (line.prompt !== undefined) {
    return <div className="mt-1.5 whitespace-pre-wrap break-words text-white"><span className="text-emerald-400">{line.prompt} $</span> {line.text}</div>;
  }
  return <div className={`min-h-[1.25em] whitespace-pre-wrap break-words ${TONES[line.tone]}`}>{line.text}</div>;
});

function MissionPanel({ git, onOpen }: { git: Git; onOpen: (id: string, fresh?: boolean) => void }) {
  const [hint, setHint] = useState(false);
  const mission = MISSIONS.find(({ id }) => id === git.practice?.id);
  useEffect(() => setHint(false), [mission]);
  if (!mission) {
    return (
      <div className="p-3">
        {git.practice
          ? <p className="text-slate-200">Free practice: two files and no goals. Try any command; &quot;help&quot; lists them.</p>
          : <p className="text-slate-200">Learn Git in five short missions with practice files, or type commands to use Git on your own files here.</p>}
        <ol className="mt-2 flex flex-wrap gap-1.5">
          {MISSIONS.map(({ id, title }, i) => (
            <li key={id}>
              <button type="button" className="studio-tool inline-flex items-center gap-1" onClick={() => onOpen(id)}>
                {git.done.includes(id) ? <Check className="h-3.5 w-3.5 text-emerald-300" role="img" aria-label="Done" /> : <span>{i + 1}.</span>} {title}
              </button>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  const number = MISSIONS.indexOf(mission);
  const met = mission.goals.map((goal) => goal.met(git.world));
  const complete = met.every(Boolean);
  const next = MISSIONS[number + 1];
  return (
    <div className="space-y-2 p-3" data-mission={mission.id} data-complete={complete || undefined}>
      <h3 className="font-semibold text-white">Mission {number + 1} of {MISSIONS.length}: {mission.title}</h3>
      <p className="text-slate-200">{mission.intro}</p>
      <ul className="space-y-1">
        {mission.goals.map((goal, i) => {
          const Icon = met[i] ? CircleCheck : Circle;
          return (
            <li key={goal.text} data-goal={met[i] ? 'met' : 'open'} className="flex items-start gap-1.5">
              <Icon role="img" aria-label={met[i] ? 'Done' : 'To do'} className={'mt-0.5 h-3.5 w-3.5 shrink-0 ' + (met[i] ? 'text-emerald-300' : 'text-slate-400')} />
              <span className={met[i] ? 'text-emerald-200' : 'text-slate-100'}>{goal.text}</span>
            </li>
          );
        })}
      </ul>
      <p role="status" className="font-semibold text-emerald-300">{complete ? 'Mission complete.' : ''}</p>
      <div className="flex flex-wrap gap-1.5">
        {complete && <button type="button" className="studio-tool" onClick={() => onOpen(next?.id ?? FREE_PRACTICE)}>{next ? `Next: ${next.title}` : 'Go on in free practice'}</button>}
        <button type="button" className="studio-tool inline-flex items-center gap-1" aria-expanded={hint} onClick={() => setHint(!hint)}>
          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> {hint ? 'Hide hint' : 'Hint'}
        </button>
        <button type="button" className="studio-tool inline-flex items-center gap-1" onClick={() => onOpen(mission.id, true)}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Start over
        </button>
      </div>
      {hint && (
        <div className="space-y-1 text-slate-200">
          <p>{mission.hint}</p>
          <ol className="list-decimal pl-5 font-mono text-amber-100">
            {mission.steps.map((step, i) => <li key={i} className="break-words">{step}</li>)}
          </ol>
        </div>
      )}
    </div>
  );
}

interface GitTerminalProps {
  git: Git;
  /** Called with a mission, "free", or null for the user's own files. */
  onPractice: (id: string | null, fresh?: boolean) => void;
}

export function GitTerminal({ git, onPractice }: GitTerminalProps) {
  const [typed, setTyped] = useState('');
  const [guide, setGuide] = useState(true);
  // A phone has room for one panel above the terminal.
  const [graph, setGraph] = useState(() => window.innerWidth >= 768);
  /** Typed lines, oldest first, and the place the arrow keys are at. */
  const history = useRef<string[]>([]);
  const place = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [git.lines]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const line = typed.trim();
    if (!line) return;
    if (history.current.at(-1) !== line) history.current = [...history.current, line].slice(-100);
    place.current = history.current.length;
    setTyped('');
    git.run(line);
  };
  const handleKey = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      place.current = Math.max(0, Math.min(history.current.length, place.current + (event.key === 'ArrowUp' ? -1 : 1)));
      setTyped(history.current[place.current] ?? '');
    } else if (event.key === 'Tab' && !event.shiftKey && typed) {
      // Without a completion, Tab leaves the terminal as usual.
      const done = completeLine(git.world, typed);
      if (done === null) return;
      event.preventDefault();
      setTyped(done);
    } else if (event.key === 'l' && event.ctrlKey) {
      event.preventDefault();
      git.run('clear');
    }
  };
  const open = (id: string | null, fresh?: boolean) => {
    onPractice(id, fresh);
    setGuide(true);
    input.current?.focus({ preventScroll: true });
  };

  return (
    <section aria-label="Terminal and Git" className="flex h-full min-h-0 flex-col bg-[#080c17] text-xs">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/10 bg-[#0d1324] p-2">
        <label className="flex min-w-0 flex-1 items-center gap-1.5 text-slate-300">
          <span className="sr-only">Files the terminal works on</span>
          <select
            className="min-w-0 flex-1 rounded-md border border-white/15 bg-slate-950 px-2 py-1.5 text-slate-100"
            value={git.practice?.id ?? PROJECT}
            onChange={(event) => open(event.target.value === PROJECT ? null : event.target.value)}
          >
            <option value={PROJECT}>Your project files</option>
            {MISSIONS.map(({ id, title }, i) => <option key={id} value={id}>Mission {i + 1}: {title}{git.done.includes(id) ? ' (done)' : ''}</option>)}
            <option value={FREE_PRACTICE}>Free practice</option>
          </select>
        </label>
        <span className="text-slate-300">{git.done.length} / {MISSIONS.length} done</span>
        <button type="button" className="studio-tool inline-flex items-center gap-1" aria-pressed={guide} onClick={() => setGuide(!guide)}>
          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" /> Missions
        </button>
        <button type="button" className="studio-tool inline-flex items-center gap-1" aria-pressed={graph} onClick={() => setGraph(!graph)}>
          <GitBranch className="h-3.5 w-3.5" aria-hidden="true" /> Graph
        </button>
      </div>
      {guide && (
        <div tabIndex={0} role="group" aria-label="Git missions" className="shrink-0 overflow-y-auto border-b border-white/10 bg-slate-900" style={{ maxHeight: '45%' }}>
          <MissionPanel git={git} onOpen={open} />
        </div>
      )}
      {graph && (
        <div tabIndex={0} role="group" aria-label="Commit graph" className="shrink-0 overflow-auto border-b border-white/10 bg-[#0b1020] py-1" style={{ maxHeight: '28%' }}>
          <CommitGraph repo={git.world.repo} />
        </div>
      )}
      {git.failed && <p role="alert" className="shrink-0 px-3 py-1.5 text-rose-300">The Git history is not saved: browser storage is full or blocked.</p>}
      <div
        ref={log}
        role="log"
        aria-label="Terminal output"
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono leading-5"
        onClick={() => {
          if (!window.getSelection()?.toString()) input.current?.focus({ preventScroll: true });
        }}
      >
        <p className="text-slate-400">A practice terminal inside this page. It never runs anything on your computer. Type help for the commands.</p>
        {git.lines.map((line) => <Line key={line.id} line={line} />)}
      </div>
      <form onSubmit={submit} className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#0d1324] px-3 py-2 font-mono">
        <label htmlFor="git-terminal-input" className="max-w-[40%] shrink-0 truncate text-emerald-400">{promptOf(git.world)} $<span className="sr-only"> Command</span></label>
        <input
          id="git-terminal-input"
          ref={input}
          className="min-w-0 flex-1 rounded-md border border-white/15 bg-slate-950 px-2 py-1.5 text-base text-white md:text-xs"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={2000}
          placeholder="git status"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={handleKey}
        />
      </form>
    </section>
  );
}
