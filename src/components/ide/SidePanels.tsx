import { useRef, useState, type ReactNode } from 'react';
import { Bug, CircleCheck, Download, FilePlus2, FileText, Files, GitBranch, Library, LoaderCircle, Pencil, Play, Plus, RotateCcw, ShieldCheck, Square, Terminal, Trash2, X } from 'lucide-react';
import { LanguageLogo } from '@/components/icons/LanguageLogo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { examples } from '@/data/runtimeExamples';
import { execute } from '@/lib/codeRunner';
import type { CodingLanguage } from '@/store/useGameStore';
import { MISSIONS } from './gitMissions';
import type { Debugger } from './useDebugger';
import type { Git } from './useGit';
import type { SidePanel } from './useIdeLayout';
import { currentBranch, headCommit, statusOf } from './virtualGit';
import type { IdeFile } from './workspace';

const ACTIVITIES: { id: SidePanel; label: string; Icon: typeof Files }[] = [
  { id: 'files', label: 'Explorer', Icon: Files },
  { id: 'examples', label: 'Code Examples', Icon: Library },
  { id: 'debug', label: 'Step Debugger', Icon: Bug },
  { id: 'git', label: 'Git & Source Control', Icon: GitBranch },
];

/** The icon rail. A second press on the open panel's icon closes it. On a phone the rail lies at the bottom. */
export function ActivityBar({ open, onChange, debugging, changed }: { open: SidePanel | null; onChange: (panel: SidePanel | null) => void; debugging: boolean; changed: number }) {
  return (
    <nav aria-label="Workbench" className="relative z-30 flex shrink-0 justify-around gap-1 border-line-subtle bg-surface-1 p-1 max-md:border-t md:w-11 md:flex-col md:justify-start md:border-r md:py-2">
      {ACTIVITIES.map(({ id, label, Icon }) => (
        <span key={id} className="relative inline-flex">
          <IconButton
            label={label}
            side={window.innerWidth < 768 ? 'top' : 'right'}
            aria-expanded={open === id}
            aria-controls="ide-side-panel"
            className="max-md:h-11 max-md:w-14 aria-expanded:after:hidden"
            onClick={() => onChange(open === id ? null : id)}
          >
            <Icon aria-hidden="true" />
          </IconButton>
          {id === 'debug' && debugging && <span className="pointer-events-none absolute top-1 right-1 size-2 rounded-full bg-warn" />}
          {id === 'git' && changed > 0 && <span aria-hidden="true" className="ui-num pointer-events-none absolute -right-0.5 -bottom-0.5 min-w-4 rounded-full bg-surface-3 px-1 text-center text-[11px] leading-4 text-ink">{changed}</span>}
        </span>
      ))}
    </nav>
  );
}

export function SideFrame({ title, action, onClose, children }: { title: string; action?: ReactNode; onClose: () => void; children: ReactNode }) {
  return (
    <aside
      id="ide-side-panel"
      aria-label={title}
      className="flex min-h-0 shrink-0 flex-col bg-surface-1 max-md:absolute max-md:inset-0 max-md:z-30 md:w-60 md:border-r md:border-line-subtle"
    >
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line-subtle pr-1 pl-3">
        <h2 className="ui-eyebrow mr-auto truncate">{title}</h2>
        {action}
        <IconButton label="Close panel" side="end" className="md:hidden" onClick={onClose}>
          <X aria-hidden="true" />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">{children}</div>
    </aside>
  );
}

export function FileIcon({ file }: { file: IdeFile }) {
  if (file.monacoLang === 'plaintext') return <FileText className="size-4 shrink-0 text-ink-3" aria-hidden="true" />;
  return <span className="-mr-2 inline-flex shrink-0"><LanguageLogo lang={file.monacoLang} size={15} /></span>;
}

interface ExplorerProps {
  files: IdeFile[];
  active: IdeFile;
  /** Git practice files are changed with the terminal only. */
  practice: boolean;
  note: string;
  onOpen: (index: number) => void;
  onNew: () => void;
  onRename: () => void;
  onDelete: () => void;
  onDownload: () => void;
  onReset: () => void;
  onCheck: () => void;
  onClearChecks: () => void;
  checking: boolean;
  busy: boolean;
  checks: string[];
}

export function Explorer({ files, active, practice, note, onOpen, onNew, onRename, onDelete, onDownload, onReset, onCheck, onClearChecks, checking, busy, checks }: ExplorerProps) {
  return (
    <>
      <ul className="space-y-0.5">
        {files.map((file, index) => (
          <li key={file.name} className={`flex items-center rounded-control ${file === active ? 'bg-surface-3' : 'hover:bg-surface-2'}`}>
            <button
              type="button"
              aria-pressed={file === active}
              className={`flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-control px-2 font-mono text-[13px] ${file === active ? 'font-semibold text-ink' : 'text-ink-2'}`}
              onClick={() => onOpen(index)}
            >
              <FileIcon file={file} />
              <span className="truncate">{file.name}</span>
            </button>
            {file === active && !practice && (
              <>
                <IconButton label={'Rename ' + file.name} side="end" className="size-8" onClick={onRename}>
                  <Pencil className="!size-3.5" aria-hidden="true" />
                </IconButton>
                <IconButton label={files.length === 1 ? 'The last file cannot be deleted' : 'Delete ' + file.name} side="end" className="size-8" disabled={files.length === 1} onClick={onDelete}>
                  <Trash2 className="!size-3.5" aria-hidden="true" />
                </IconButton>
              </>
            )}
          </li>
        ))}
      </ul>
      {note && <p className="px-2 pt-2 text-xs leading-relaxed text-ink-3">{note}</p>}
      <h3 className="ui-eyebrow mt-4 mb-1 border-t border-line-subtle px-2 pt-3">Workspace</h3>
      <div className="flex flex-col *:justify-start">
        <Button size="sm" variant="ghost" className="min-h-9" disabled={practice} icon={<FilePlus2 aria-hidden="true" />} onClick={onNew}>New file</Button>
        <Button size="sm" variant="ghost" className="min-h-9" icon={<Download aria-hidden="true" />} onClick={onDownload}>
          {files.length > 1 ? `Download ${files.length} files` : 'Download file'}
        </Button>
        <Button size="sm" variant="ghost" className="min-h-9" disabled={practice} icon={<RotateCcw aria-hidden="true" />} onClick={onReset}>Reset to starter</Button>
        <Button size="sm" variant="ghost" className="min-h-9" disabled={checking || busy} icon={checking ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />} onClick={onCheck}>
          {checking ? 'Testing programs…' : 'Check runtimes'}
        </Button>
      </div>
      {(checking || checks.length > 0) && (
        <section aria-label="Runtime report" aria-live="polite" className="ui-inset mt-2 p-2.5 text-xs text-ink-2">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-ink">{window.location.protocol === 'file:' ? 'This HTML file' : 'This browser'}</strong>
            {!checking && <IconButton label="Dismiss" side="end" className="size-7" onClick={onClearChecks}><X aria-hidden="true" /></IconButton>}
          </div>
          {checks.map((line) => <p key={line} className="mt-1 break-words tabular-nums">{line}</p>)}
        </section>
      )}
    </>
  );
}

/** Small programs to read and run. They never touch the user's files unless one is added as a new file. */
export function Examples({ lang, full, onAdd }: { lang: CodingLanguage; full: boolean; onAdd: (name: string, code: string) => void }) {
  const [picked, pick] = useState(0);
  const [output, setOutput] = useState('');
  const ticket = useRef(0);
  const list = examples[lang];
  const [name, title, code] = list[picked] ?? list[0];
  const run = async () => {
    const mine = ++ticket.current;
    setOutput('Running…');
    const text = await execute(lang === 'web' ? 'javascript' : lang, code).catch(String);
    if (mine === ticket.current) setOutput(text);
  };
  return (
    <>
      <div role="group" aria-label="Libraries" className="flex flex-wrap gap-1">
        {list.map(([label], i) => (
          <button
            key={label}
            type="button"
            aria-pressed={i === picked}
            className="ui-badge max-md:min-h-9 max-md:px-3 aria-pressed:border-(--accent-line) aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
            onClick={() => {
              pick(i);
              ticket.current++;
              setOutput('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
      <pre tabIndex={0} aria-label={`${name} example`} className="ui-well mt-2 overflow-x-auto p-2.5 text-xs leading-relaxed text-ink select-text">{code}</pre>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Button size="sm" icon={<Play aria-hidden="true" />} onClick={run}>Run example</Button>
        <Button size="sm" variant="ghost" disabled={full} title={full ? 'This workspace is full' : undefined} icon={<Plus aria-hidden="true" />} onClick={() => onAdd(name, code)}>Add as file</Button>
      </div>
      <pre aria-live="polite" className="mt-2 text-xs break-words whitespace-pre-wrap text-ok">{output}</pre>
      <p className="mt-2 text-xs text-ink-3">Examples run on their own. Your files stay unchanged.</p>
    </>
  );
}

const KEYS = [['F9', 'Breakpoint on the cursor line'], ['F5', 'Start, or go to the next breakpoint'], ['F10', 'Step forward'], ['Shift F10', 'Step back'], ['Shift F5', 'Stop']];

export function DebugSide({ debug, busy, onStart, onJump }: { debug: Debugger; busy: boolean; onStart: () => void; onJump: (line: number) => void }) {
  const { available, active, breakpoints } = debug;
  return (
    <div className="px-1 text-[13px]">
      <p className="mb-2 text-ink-2">{available ? 'Records your program line by line, so you can walk forward and back and see every variable.' : 'Open a JavaScript or Python file to debug it.'}</p>
      <Button size="sm" className="w-full min-h-9" disabled={!available || busy} icon={active ? <Square aria-hidden="true" /> : <Bug aria-hidden="true" />} onClick={() => (active ? debug.stop() : onStart())}>
        {active ? 'Stop debugging' : 'Start debugging'}
      </Button>
      <h3 className="ui-eyebrow mt-4 mb-1.5">Breakpoints</h3>
      {breakpoints.length ? (
        <ul className="space-y-0.5">
          {breakpoints.map((line) => (
            <li key={line} className="flex items-center rounded-control hover:bg-surface-2">
              <button type="button" className="flex min-h-8 flex-1 items-center gap-2 rounded-control px-2 text-left text-ink tabular-nums" onClick={() => onJump(line)}>
                <span aria-hidden="true" className="size-2.5 rounded-full bg-bad" /> Line {line}
              </button>
              <IconButton label={`Remove breakpoint on line ${line}`} side="end" className="size-8" onClick={() => debug.toggle(line)}><X aria-hidden="true" /></IconButton>
            </li>
          ))}
        </ul>
      ) : <p className="text-ink-3">None yet. Click left of a line number to set one.</p>}
      <h3 className="ui-eyebrow mt-4 mb-1.5">Keys</h3>
      <dl className="space-y-1.5">
        {KEYS.map(([key, text]) => (
          <div key={key} className="flex items-baseline gap-2">
            <dt className="w-20 shrink-0"><kbd className="ui-kbd">{key}</kbd></dt>
            <dd className="text-ink-2">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const MARKS = { 'new file': ['A', 'text-ok'], modified: ['M', 'text-warn'], deleted: ['D', 'text-bad'] } as const;

/** How many files differ from the last commit or the staging area. */
export function changeCount({ repo, files }: Git['world']): number {
  if (!repo) return 0;
  const { staged, unstaged, untracked, conflicts } = statusOf(repo, files);
  return new Set([...staged.map((c) => c.name), ...unstaged.map((c) => c.name), ...untracked, ...conflicts]).size;
}

export function GitSide({ git, onTerminal, onMission }: { git: Git; onTerminal: () => void; onMission: (id: string) => void }) {
  const { repo, files } = git.world;
  const status = repo && statusOf(repo, files);
  const list = (title: string, items: (readonly [string, string, string])[]) =>
    items.length > 0 && (
      <section aria-label={title} className="mt-3">
        <h3 className="ui-eyebrow mb-1">{title}</h3>
        <ul className="font-mono">
          {items.map(([name, mark, tone]) => (
            <li key={name} className="flex min-h-7 items-center justify-between gap-2 text-ink-2"><span className="truncate">{name}</span><span className={`font-bold ${tone}`}>{mark}</span></li>
          ))}
        </ul>
      </section>
    );
  const last = repo && headCommit(repo);
  return (
    <div className="px-1 text-[13px]">
      {repo && status ? (
        <>
          <p className="flex items-center gap-2 text-ink"><GitBranch className="size-4 text-accent-text" aria-hidden="true" /><span className="truncate font-mono font-semibold">{currentBranch(repo) ?? 'detached HEAD'}</span></p>
          <p className="mt-1 break-words text-ink-3">{last ? `Last commit: ${last.message.split('\n')[0]}` : 'No commits yet'}</p>
          {list('Conflicts', status.conflicts.map((name) => [name, '!', 'text-bad']))}
          {list('Staged', status.staged.map(({ name, kind }) => [name, ...MARKS[kind]]))}
          {list('Changes', [...status.unstaged.map(({ name, kind }) => [name, ...MARKS[kind]] as const), ...status.untracked.map((name) => [name, 'U', 'text-info'] as const)])}
          {!status.staged.length && !status.unstaged.length && !status.untracked.length && !status.conflicts.length && <p className="mt-3 flex items-center gap-2 text-ink-2"><CircleCheck className="size-4 text-ok" aria-hidden="true" />No changes</p>}
        </>
      ) : <p className="text-ink-2">These files have no repository yet. Type git init in the terminal to start one.</p>}
      <Button size="sm" className="mt-3 min-h-9 w-full" icon={<Terminal aria-hidden="true" />} onClick={onTerminal}>Open Git terminal</Button>
      <div className="mt-4 mb-1 flex items-center justify-between"><h3 className="ui-eyebrow">Missions</h3><Badge>{git.done.length}/{MISSIONS.length}</Badge></div>
      <ol>
        {MISSIONS.map(({ id, title }, i) => (
          <li key={id}>
            <button type="button" aria-pressed={git.practice?.id === id} className="flex min-h-9 w-full items-center gap-2 rounded-control px-2 text-left text-ink-2 hover:bg-surface-2 aria-pressed:bg-surface-3 aria-pressed:text-ink" onClick={() => onMission(id)}>
              {git.done.includes(id) ? <CircleCheck role="img" aria-label="Done" className="size-4 shrink-0 text-ok" /> : <span className="ui-num w-4 shrink-0 text-center text-xs text-ink-3">{i + 1}</span>}
              {title}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
