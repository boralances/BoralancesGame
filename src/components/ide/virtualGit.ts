import { sha1 } from '@/components/ide/sha1';
import { countChanges, mergeText, unifiedHunks } from '@/components/ide/textDiff';

/** File name to text. The names are flat: the IDE has no folders. */
export type Tree = ReadonlyMap<string, string>;

export interface Commit {
  id: string;
  parents: string[];
  message: string;
  tree: Tree;
  /** Milliseconds, for the log only. It is not part of the hash, so the same work gives the same hashes. */
  time: number;
}

export interface Repo {
  /** Oldest first. A commit always comes after its parents. */
  commits: readonly Commit[];
  branches: ReadonlyMap<string, string>;
  head: { branch: string } | { commit: string };
  /** The staging area. */
  index: Tree;
  /** Files a merge could not finish. */
  conflicts: readonly string[];
  /** `before` holds the files the merge touched, as they were. Null stands for a file that did not exist. */
  merging: { commit: string; message: string; before: ReadonlyMap<string, string | null> } | null;
}

/** Files on one side, history on the other, and what the last destructive command replaced. */
export interface World {
  files: Tree;
  repo: Repo | null;
  undo: { command: string; files: ReadonlyMap<string, string | null>; repo?: Repo } | null;
}

export interface Rules {
  maxFiles: number;
  /** Why a new file cannot have this name, or null. */
  nameProblem: (name: string, others: string[]) => string | null;
}

export type Tone = 'plain' | 'error' | 'add' | 'remove' | 'hunk' | 'strong' | 'note';
export interface OutputLine {
  text: string;
  tone: Tone;
}
export interface Result {
  world: World;
  output: OutputLine[];
  ok: boolean;
}

export const MAX_COMMITS = 200;
export const MAX_BRANCHES = 30;
const MAX_LINE = 2000;
const MAX_FILE = 500_000;
/** Text kept in one history. Browser storage holds about five times this. */
export const MAX_HISTORY_TEXT = 700_000;

export const emptyWorld = (files: Iterable<[string, string]> = []): World => ({ files: new Map(files), repo: null, undo: null });
export const short = (id: string) => id.slice(0, 7);

class GitError extends Error {
  constructor(
    message: string,
    readonly hints: string[] = []
  ) {
    super(message);
  }
}
const fail = (message: string, ...hints: string[]): never => {
  throw new GitError(message, hints);
};

// Reading history

const findCommit = (repo: Repo, id: string | undefined) => (id ? repo.commits.find((commit) => commit.id === id) : undefined);
export const headId = (repo: Repo): string | undefined => ('branch' in repo.head ? repo.branches.get(repo.head.branch) : repo.head.commit);
export const headCommit = (repo: Repo) => findCommit(repo, headId(repo));
export const currentBranch = (repo: Repo): string | null => ('branch' in repo.head ? repo.head.branch : null);
const headTree = (repo: Repo): Tree => headCommit(repo)?.tree ?? new Map();

/** The commit itself and everything before it. */
export function ancestors(repo: Repo, id: string | undefined): Set<string> {
  const seen = new Set<string>();
  const waiting = id ? [id] : [];
  while (waiting.length) {
    const next = waiting.pop()!;
    if (seen.has(next)) continue;
    seen.add(next);
    waiting.push(...(findCommit(repo, next)?.parents ?? []));
  }
  return seen;
}

/** The newest commit both histories share. */
function mergeBase(repo: Repo, a: string, b: string): Commit | undefined {
  const left = ancestors(repo, a);
  const right = ancestors(repo, b);
  return repo.commits.findLast((commit) => left.has(commit.id) && right.has(commit.id));
}

function resolveCommit(repo: Repo, text: string): Commit | undefined {
  const [, name, steps] = /^(.*?)((?:~\d*|\^)*)$/.exec(text)!;
  let id = name === 'HEAD' || name === '@' ? headId(repo) : repo.branches.get(name);
  if (!id && /^[0-9a-f]{4,40}$/.test(name)) {
    const matches = repo.commits.filter((commit) => commit.id.startsWith(name));
    if (matches.length === 1) id = matches[0].id;
  }
  let commit = findCommit(repo, id);
  for (const step of steps.match(/~\d*|\^/g) ?? []) {
    const count = Math.min(MAX_COMMITS, step[1] ? Number(step.slice(1)) : 1);
    for (let i = 0; i < count; i++) commit = findCommit(repo, commit?.parents[0]);
  }
  return commit;
}

// Comparing trees

type Change = { name: string; kind: 'new file' | 'modified' | 'deleted' };

export function changes(before: Tree, after: Tree): Change[] {
  const names = [...new Set([...before.keys(), ...after.keys()])].sort();
  return names.flatMap((name): Change[] => {
    if (before.get(name) === after.get(name)) return [];
    return [{ name, kind: !before.has(name) ? 'new file' : !after.has(name) ? 'deleted' : 'modified' }];
  });
}

export interface Status {
  staged: Change[];
  unstaged: Change[];
  untracked: string[];
  conflicts: readonly string[];
}

export function statusOf(repo: Repo, files: Tree): Status {
  const settled = ({ name }: Change) => !repo.conflicts.includes(name);
  const work = changes(repo.index, files).filter(settled);
  return {
    staged: changes(headTree(repo), repo.index).filter(settled),
    unstaged: work.filter((change) => change.kind !== 'new file'),
    untracked: work.filter((change) => change.kind === 'new file').map((change) => change.name),
    conflicts: repo.conflicts,
  };
}

export const isClean = (repo: Repo, files: Tree) => {
  const { staged, unstaged, conflicts } = statusOf(repo, files);
  return !staged.length && !unstaged.length && !conflicts.length;
};

const blobId = (text: string) => sha1(`blob ${new TextEncoder().encode(text).length}\0${text}`);

/** Everything one command prints, gathered while it runs. */
class Printer {
  readonly lines: OutputLine[] = [];
  say(text: string, tone: Tone = 'plain') {
    for (const row of text.split('\n')) this.lines.push({ text: row, tone });
  }
}

function printDiff(out: Printer, before: Tree, after: Tree, only: string[]) {
  for (const { name, kind } of changes(before, after)) {
    if (only.length && !only.includes(name)) continue;
    const old = before.get(name) ?? '';
    const now = after.get(name) ?? '';
    out.say(`diff --git a/${name} b/${name}`, 'strong');
    if (kind === 'new file') out.say('new file mode 100644', 'strong');
    if (kind === 'deleted') out.say('deleted file mode 100644', 'strong');
    const ids = [before.has(name) ? short(blobId(old)) : '0000000', after.has(name) ? short(blobId(now)) : '0000000'];
    out.say(`index ${ids.join('..')}${kind === 'modified' ? ' 100644' : ''}`, 'strong');
    if (!old && !now) continue;
    out.say(`--- ${before.has(name) ? 'a/' + name : '/dev/null'}`, 'strong');
    out.say(`+++ ${after.has(name) ? 'b/' + name : '/dev/null'}`, 'strong');
    for (const row of unifiedHunks(old, now)) out.say(row, row[0] === '+' ? 'add' : row[0] === '-' ? 'remove' : row[0] === '@' ? 'hunk' : 'plain');
  }
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function summary(before: Tree, after: Tree) {
  const rows = changes(before, after).map((change) => ({ ...change, ...countChanges(before.get(change.name) ?? '', after.get(change.name) ?? '') }));
  const added = rows.reduce((sum, row) => sum + row.added, 0);
  const removed = rows.reduce((sum, row) => sum + row.removed, 0);
  const parts = [`${plural(rows.length, 'file')} changed`];
  if (added || !removed) parts.push(`${plural(added, 'insertion')}(+)`);
  if (removed || !added) parts.push(`${plural(removed, 'deletion')}(-)`);
  return { rows, total: ' ' + parts.join(', ') };
}

const printModes = (out: Printer, rows: Change[]) => {
  for (const { name, kind } of rows) if (kind !== 'modified') out.say(` ${kind === 'deleted' ? 'delete' : 'create'} mode 100644 ${name}`);
};

function printStat(out: Printer, before: Tree, after: Tree) {
  const { rows, total } = summary(before, after);
  const width = Math.max(...rows.map((row) => row.name.length));
  const digits = Math.max(...rows.map((row) => String(row.added + row.removed).length));
  for (const row of rows) {
    const count = row.added + row.removed;
    const scale = Math.min(1, 40 / count);
    const bar = '+'.repeat(Math.ceil(row.added * scale)) + '-'.repeat(Math.ceil(row.removed * scale));
    out.say(` ${row.name.padEnd(width)} | ${String(count).padStart(digits)} ${bar}`.trimEnd());
  }
  out.say(total);
  printModes(out, rows);
}

// The graph

export interface GraphRow {
  commit: Commit;
  lane: number;
  /** One line to every parent. `via` is the lane it runs in before it reaches the parent's own lane. */
  links: { to: string; via: number }[];
}

/** Places commits, newest first, in lanes. The branch named first keeps the left lane. */
export function graphRows(repo: Repo, tips: string[], first?: string): GraphRow[] {
  const shown = new Set(tips.flatMap((tip) => [...ancestors(repo, tip)]));
  const lanes: (string | null)[] = first && shown.has(first) ? [first] : [];
  const free = () => {
    const at = lanes.indexOf(null);
    return at < 0 ? lanes.length : at;
  };
  return repo.commits
    .filter((commit) => shown.has(commit.id))
    .reverse()
    .map((commit) => {
      let lane = lanes.indexOf(commit.id);
      if (lane < 0) lane = free();
      for (const [i, id] of lanes.entries()) if (id === commit.id) lanes[i] = null;
      const links = commit.parents.map((parent, i) => {
        let via = i ? lanes.indexOf(parent) : lane;
        if (via < 0) via = free();
        lanes[via] = parent;
        return { to: parent, via };
      });
      return { commit, lane, links };
    });
}

/** The same graph in characters, as `git log --graph` draws it: a prefix for the commit and rows below it. */
function textGraph(commits: Commit[]): { prefix: string; below: string[]; rest: string }[] {
  const columns: string[] = [];
  return commits.map((commit) => {
    let at = columns.indexOf(commit.id);
    if (at < 0) at = columns.push(commit.id) - 1;
    let prefix = columns.map((_, i) => (i === at ? '*' : '|')).join(' ');
    const below: string[] = [];
    const [parent, second] = commit.parents;
    if (!parent) columns.splice(at, 1);
    else columns[at] = parent;
    if (second) {
      below.push(columns.map((_, i) => (i < at ? '| ' : i === at ? '|\\' : ' \\')).join(''));
      columns.splice(at + 1, 0, second);
      prefix += '  ';
    }
    for (let right = 1; right < columns.length; right++) {
      const left = columns.indexOf(columns[right]);
      if (left === right) continue;
      // Two lines lead to the same commit: the right one walks over to the left one.
      const after = columns.length - right - 1;
      columns.splice(right, 1);
      for (let place = right; place > left; place--) {
        const row: string[] = Array.from({ length: 2 * columns.length + 1 }, (_, i) => (i % 2 ? ' ' : i / 2 < columns.length ? '|' : ' '));
        row[2 * place - 1] = '/';
        if (place === right) for (let i = 0; i < after; i++) [row[2 * (right + i)], row[2 * (right + i) + 1]] = [' ', '/'];
        below.push(row.join('').trimEnd());
      }
      right--;
    }
    return { prefix, below, rest: columns.map(() => '|').join(' ') };
  });
}

// Commands

interface Run {
  world: World;
  rules: Rules;
  out: Printer;
  now: number;
  command: string;
}

const NO_REPO = 'fatal: not a git repository (or any of the parent directories): .git';
const needRepo = ({ world }: Run): Repo => world.repo ?? fail(NO_REPO, 'Type "git init" to start one here.');
const setRepo = (run: Run, change: Partial<Repo>) => {
  run.world = { ...run.world, repo: { ...run.world.repo!, ...change } };
};

/** Puts new files in place, unless the IDE could not hold them. */
function setFiles(run: Run, files: Tree, keepUndo = false) {
  const names = [...files.keys()];
  if (!names.length) fail('error: that would leave no files at all, and the editor needs one.');
  if (names.length > run.rules.maxFiles) fail(`error: that would give ${names.length} files, and at most ${run.rules.maxFiles} fit here.`);
  if (new Set(names.map((name) => name.toLowerCase())).size < names.length) fail('error: two files would have names that differ only in capital letters.');
  if (keepUndo) {
    const before = run.world.files;
    const touched = changes(before, files).map(({ name }) => [name, before.get(name) ?? null] as const);
    if (touched.length) run.world = { ...run.world, undo: { command: run.command, files: new Map(touched) } };
  }
  run.world = { ...run.world, files };
}

function setHead(run: Run, id: string) {
  const repo = run.world.repo!;
  if ('branch' in repo.head) setRepo(run, { branches: new Map(repo.branches).set(repo.head.branch, id) });
  else setRepo(run, { head: { commit: id } });
}

function addCommit(run: Run, message: string, parents: string[], tree: Tree): Commit {
  const repo = run.world.repo!;
  if (repo.commits.length >= MAX_COMMITS) fail(`error: this history is full (${MAX_COMMITS} commits).`, 'To start a new one and keep your files: rm -rf .git');
  const known = new Set(repo.commits.flatMap((commit) => [...commit.tree.values()]));
  for (const text of tree.values()) known.add(text);
  let size = 0;
  for (const text of known) size += text.length;
  if (size > MAX_HISTORY_TEXT) fail('error: the files in this history are too large to keep in the browser.', 'To start a new one and keep your files: rm -rf .git');
  const listing = [...tree].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, text]) => `${name} ${blobId(text)}`);
  const base = [...listing, ...parents.map((parent) => 'parent ' + parent), '', message].join('\n');
  let id = sha1('commit ' + base);
  while (findCommit(repo, id)) id = sha1(id + base);
  const commit: Commit = { id, parents, message, tree: new Map(tree), time: run.now };
  setRepo(run, { commits: [...repo.commits, commit] });
  setHead(run, id);
  return commit;
}

const list = (names: string[]) => names.map((name) => '\t' + name);

/** Moves the files from one commit to another and leaves every other change alone, or refuses. */
function moveFiles(run: Run, target: Tree, action: 'checkout' | 'merge') {
  const repo = run.world.repo!;
  const { files } = run.world;
  const from = headTree(repo);
  const next = new Map(files);
  const index = new Map(repo.index);
  const changed: string[] = [];
  const untracked: string[] = [];
  for (const { name } of changes(from, target)) {
    const wanted = target.get(name);
    const tracked = repo.index.has(name) || from.has(name);
    if (!tracked && files.has(name) && files.get(name) !== wanted) untracked.push(name);
    else if (tracked && (repo.index.get(name) !== from.get(name) || files.get(name) !== from.get(name))) {
      if (files.get(name) !== wanted || repo.index.get(name) !== wanted) changed.push(name);
    }
    if (wanted === undefined) {
      next.delete(name);
      index.delete(name);
    } else {
      next.set(name, wanted);
      index.set(name, wanted);
    }
  }
  const verb = action === 'merge' ? 'merge' : 'switch branches';
  if (changed.length)
    fail(`error: Your local changes to the following files would be overwritten by ${action}:`, ...list(changed), `Please commit your changes before you ${verb}.`, 'Aborting');
  if (untracked.length)
    fail(`error: The following untracked working tree files would be overwritten by ${action}:`, ...list(untracked), `Please move or remove them before you ${verb}.`, 'Aborting');
  setFiles(run, next);
  setRepo(run, { index });
}

function noMerge(repo: Repo, what: string) {
  if (repo.merging) fail(`fatal: cannot ${what} while merging`, 'Finish with "git commit", or stop with "git merge --abort".');
}

function init(run: Run) {
  if (run.world.repo) return run.out.say('Reinitialized existing Git repository in ~/project/.git/');
  run.world = {
    ...run.world,
    repo: { commits: [], branches: new Map(), head: { branch: 'main' }, index: new Map(), conflicts: [], merging: null },
  };
  run.out.say('Initialized empty Git repository in ~/project/.git/');
}

function status(run: Run, args: string[]) {
  const { out } = run;
  const repo = needRepo(run);
  const now = statusOf(repo, run.world.files);
  if (args.some((arg) => arg === '-s' || arg === '--short' || arg === '--porcelain')) {
    const letters = { 'new file': 'A', modified: 'M', deleted: 'D' };
    const rows = new Map<string, string>();
    for (const { name, kind } of now.staged) rows.set(name, letters[kind] + ' ');
    for (const { name, kind } of now.unstaged) rows.set(name, (rows.get(name)?.[0] ?? ' ') + letters[kind]);
    for (const name of now.conflicts) rows.set(name, 'UU');
    for (const [name, code] of [...rows].sort(([a], [b]) => (a < b ? -1 : 1))) out.say(`${code} ${name}`);
    for (const name of now.untracked) out.say(`?? ${name}`);
    return;
  }
  const branch = currentBranch(repo);
  out.say(branch ? `On branch ${branch}` : `HEAD detached at ${short(headId(repo)!)}`);
  if (!repo.commits.length || !headId(repo)) out.say('\nNo commits yet');
  if (repo.merging) {
    if (now.conflicts.length) out.say('You have unmerged paths.\n  (fix conflicts and run "git commit")\n  (use "git merge --abort" to abort the merge)');
    else out.say('All conflicts fixed but you are still merging.\n  (use "git commit" to conclude merge)');
  }
  // An empty line stands between parts, but not right below the branch name.
  let started = !headId(repo) || Boolean(repo.merging);
  const section = (title: string) => {
    out.say((started ? '\n' : '') + title);
    started = true;
  };
  const row = ({ name, kind }: Change) => `\t${(kind + ':').padEnd(12)}${name}`;
  if (now.staged.length) {
    section('Changes to be committed:');
    out.say(headId(repo) ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)');
    for (const change of now.staged) out.say(row(change), 'add');
  }
  if (now.conflicts.length) {
    section('Unmerged paths:\n  (use "git add <file>..." to mark resolution)');
    for (const name of now.conflicts) {
      const [ours, theirs] = [headTree(repo).has(name), findCommit(repo, repo.merging?.commit)?.tree.has(name)];
      out.say(`\t${ours && theirs ? 'both modified:  ' : ours ? 'deleted by them:' : 'deleted by us:  '} ${name}`, 'remove');
    }
  }
  if (now.unstaged.length) {
    const removed = now.unstaged.some((change) => change.kind === 'deleted');
    section(`Changes not staged for commit:\n  (use "git add${removed ? '/rm' : ''} <file>..." to update what will be committed)`);
    out.say('  (use "git restore <file>..." to discard changes in working directory)');
    for (const change of now.unstaged) out.say(row(change), 'remove');
  }
  if (now.untracked.length) {
    section('Untracked files:\n  (use "git add <file>..." to include in what will be committed)');
    for (const name of now.untracked) out.say('\t' + name, 'remove');
  }
  if (now.staged.length || repo.merging) return;
  if (now.unstaged.length) out.say('\nno changes added to commit (use "git add" and/or "git commit -a")');
  else if (now.untracked.length) out.say('\nnothing added to commit but untracked files present (use "git add" to track)');
  else out.say(headId(repo) ? 'nothing to commit, working tree clean' : '\nnothing to commit (create/copy files and use "git add" to track)');
}

/** Names a command was given, with "." standing for every file. */
function pick(names: string[], known: string[]): string[] {
  if (names.some((name) => name === '.' || name === '*' || name === './')) return known;
  return names.map((name) => name.replace(/^\.\//, '')).map((name) => {
    if (!known.includes(name)) fail(`fatal: pathspec '${name}' did not match any files`, known.length ? `Files here: ${known.join(', ')}` : '');
    return name;
  });
}

function stage(run: Run, names: string[]) {
  const repo = run.world.repo!;
  const index = new Map(repo.index);
  for (const name of names) {
    const text = run.world.files.get(name);
    if (text === undefined) index.delete(name);
    else index.set(name, text);
  }
  setRepo(run, { index, conflicts: repo.conflicts.filter((name) => !names.includes(name)) });
}

function add(run: Run, args: string[]) {
  const repo = needRepo(run);
  const everything = args.some((arg) => arg === '-A' || arg === '--all' || arg === '-u');
  const names = args.filter((arg) => !arg.startsWith('-'));
  if (!everything && !names.length) return run.out.say('Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?');
  const known = [...new Set([...run.world.files.keys(), ...repo.index.keys(), ...repo.conflicts])].sort();
  const chosen = everything ? known : pick(names, known);
  const marked = chosen.filter((name) => repo.conflicts.includes(name) && /^(<{7}|>{7}) /m.test(run.world.files.get(name) ?? ''));
  stage(run, args.includes('-u') ? chosen.filter((name) => repo.index.has(name)) : chosen);
  for (const name of marked) run.out.say(`note: ${name} still has conflict markers (<<<<<<<, =======, >>>>>>>). Edit it and add it again before you commit.`, 'note');
}

function commit(run: Run, args: string[]) {
  let repo = needRepo(run);
  let message: string | undefined;
  let all = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (/^-a?m$/.test(arg)) {
      if (args[i + 1] === undefined) fail(`error: switch \`m' requires a value`, 'Write the message in quotes: git commit -m "Add menu"');
      all ||= arg === '-am';
      // Git puts several -m texts in separate paragraphs.
      message = message === undefined ? args[++i] : message + '\n\n' + args[++i];
    } else if (arg.startsWith('--message=')) message = arg.slice(10);
    else if (arg === '-a' || arg === '--all') all = true;
    else if (arg === '--no-edit' && repo.merging) message = repo.merging.message;
    else if (arg.startsWith('-')) fail(`error: this trainer does not know the option '${arg}' for commit`, 'Use: git commit -m "message"');
    else fail(`error: pathspec '${arg}' did not match any file(s) known to git`, 'A message with spaces needs quotes: git commit -m "Add menu"');
  }
  if (all) {
    stage(run, [...repo.index.keys(), ...repo.conflicts]);
    repo = run.world.repo!;
  }
  if (repo.conflicts.length)
    fail('error: Committing is not possible because you have unmerged files.', "hint: Fix them up in the work tree, and then use 'git add <file>'", 'hint: as appropriate to mark resolution and make a commit.', ...repo.conflicts.map((name) => 'U\t' + name));
  const before = headTree(repo);
  if (!repo.merging && !changes(before, repo.index).length) {
    status(run, []);
    throw new GitError('');
  }
  message ??= repo.merging?.message;
  if (message === undefined) fail('error: this terminal has no text editor for the message', 'Give it on the same line: git commit -m "Add menu"');
  if (!message!.trim()) fail('Aborting commit due to empty commit message.');
  const parent = headId(repo);
  const parents = [parent, repo.merging?.commit].filter((id) => id !== undefined);
  const made = addCommit(run, message!.trim().slice(0, 1000), parents, repo.index);
  setRepo(run, { merging: null });
  const place = currentBranch(repo) ?? 'detached HEAD';
  run.out.say(`[${place}${parent ? '' : ' (root-commit)'} ${short(made.id)}] ${made.message.split('\n')[0]}`);
  if (parents.length < 2) {
    const { rows, total } = summary(before, repo.index);
    run.out.say(total);
    printModes(run.out, rows);
  }
}

function branchNameProblem(repo: Repo, name: string) {
  if (!/^[A-Za-z0-9_][\w./-]*$/.test(name) || /\.\.|\/\/|\/\.|[./]$|\.lock$/.test(name) || name === 'HEAD' || name.length > 60)
    fail(`fatal: '${name}' is not a valid branch name`, 'Use letters, numbers and dashes, for example add-menu.');
  if (repo.branches.has(name)) fail(`fatal: a branch named '${name}' already exists`);
  if (repo.branches.size >= MAX_BRANCHES) fail(`fatal: this practice repository is full (${MAX_BRANCHES} branches)`);
}

const startPoint = (repo: Repo, name: string | undefined): Commit => {
  if (name) return resolveCommit(repo, name) ?? fail(`fatal: not a valid object name: '${name}'`);
  return headCommit(repo) ?? fail(`fatal: not a valid object name: '${currentBranch(repo)}'`, 'Make the first commit before you create a branch.');
};

function branch(run: Run, args: string[]) {
  const repo = needRepo(run);
  const { out } = run;
  const [first, ...rest] = args;
  const current = currentBranch(repo);
  if (!first || ['-a', '--list', '-v', '-l'].includes(first)) {
    if (!current) out.say(`* (HEAD detached at ${short(headId(repo)!)})`, 'add');
    for (const [name, id] of [...repo.branches].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const tip = first === '-v' ? ` ${short(id)} ${findCommit(repo, id)!.message.split('\n')[0]}` : '';
      out.say((name === current ? '* ' : '  ') + name + tip, name === current ? 'add' : 'plain');
    }
    return;
  }
  if (first === '--show-current') return out.say(current ?? '');
  if (first === '-d' || first === '-D' || first === '--delete') {
    if (!rest.length) fail('fatal: branch name required');
    for (const name of rest) {
      const id = run.world.repo!.branches.get(name) ?? fail(`error: branch '${name}' not found`);
      if (name === current) fail(`error: cannot delete branch '${name}' used by worktree at '~/project'`, 'Switch to another branch first.');
      if (first !== '-D' && !ancestors(repo, headId(repo)).has(id))
        fail(`error: the branch '${name}' is not fully merged`, `hint: If you are sure you want to delete it, run 'git branch -D ${name}'`);
      const branches = new Map(run.world.repo!.branches);
      branches.delete(name);
      setRepo(run, { branches });
      out.say(`Deleted branch ${name} (was ${short(id)}).`);
    }
    return;
  }
  if (first === '-m' || first === '-M' || first === '--move') {
    const [from, to] = rest.length > 1 ? rest : [current ?? fail('fatal: cannot rename while HEAD is detached'), rest[0]];
    if (!to) fail('fatal: branch name required');
    const id = repo.branches.get(from);
    if (!id && from !== current) fail(`error: no branch named '${from}'`);
    branchNameProblem(repo, to);
    const branches = new Map([...repo.branches].map(([name, at]) => [name === from ? to : name, at] as const));
    return setRepo(run, { branches, head: from === current ? { branch: to } : repo.head });
  }
  if (first.startsWith('-')) fail(`error: this trainer does not know the option '${first}' for branch`);
  const start = startPoint(repo, rest[0]);
  branchNameProblem(repo, first);
  setRepo(run, { branches: new Map(repo.branches).set(first, start.id) });
}

function goTo(run: Run, target: Commit, head: Repo['head']) {
  moveFiles(run, target.tree, 'checkout');
  setRepo(run, { head });
  const kept = statusOf(run.world.repo!, run.world.files);
  for (const { name, kind } of [...kept.staged, ...kept.unstaged]) run.out.say(`${kind === 'deleted' ? 'D' : kind === 'modified' ? 'M' : 'A'}\t${name}`);
}

function createAndSwitch(run: Run, name: string | undefined, start: string | undefined) {
  const repo = needRepo(run);
  if (!name) return fail('fatal: branch name required', 'For example: git switch -c add-menu');
  noMerge(repo, 'switch branch');
  // Before the first commit there is nothing to point at, so only the name of the current branch changes.
  if (!headId(repo) && !start) {
    branchNameProblem(repo, name);
    setRepo(run, { head: { branch: name } });
  } else {
    const at = startPoint(repo, start);
    branchNameProblem(repo, name);
    setRepo(run, { branches: new Map(repo.branches).set(name, at.id) });
    goTo(run, at, { branch: name });
  }
  run.out.say(`Switched to a new branch '${name}'`);
}

function switchTo(run: Run, name: string, tone: 'switch' | 'checkout') {
  const repo = needRepo(run);
  if (name === '-') fail('fatal: this trainer does not remember the branch before this one', 'Name it: git switch main');
  if (name === currentBranch(repo)) return run.out.say(`Already on '${name}'`);
  noMerge(repo, 'switch branch');
  const id = repo.branches.get(name);
  if (id) {
    goTo(run, findCommit(repo, id)!, { branch: name });
    return run.out.say(`Switched to branch '${name}'`);
  }
  const target = resolveCommit(repo, name);
  if (!target) {
    const known = [...repo.branches.keys()];
    fail(tone === 'switch' ? `fatal: invalid reference: ${name}` : `error: pathspec '${name}' did not match any file(s) known to git`, known.length ? `Branches: ${known.join(', ')}. Create a new one with: git switch -c ${name}` : '');
  }
  if (tone === 'switch') fail(`fatal: a branch is expected, got commit '${name}'`, `hint: To look at an old commit, use: git checkout ${name}`);
  goTo(run, target!, { commit: target!.id });
  run.out.say(`Note: switching to '${name}'.\n\nYou are in 'detached HEAD' state: you look at an old commit, not at a branch.\nGo back with "git switch main", or keep new work here with "git switch -c <name>".`);
  run.out.say(`\nHEAD is now at ${short(target!.id)} ${target!.message.split('\n')[0]}`);
}

const noForce = (args: string[]) => {
  if (args.some((arg) => ['-f', '--force', '--discard-changes'].includes(arg))) fail('error: forcing is turned off here, so your work cannot be lost by accident.');
};

function doSwitch(run: Run, args: string[]) {
  noForce(args);
  if (args[0] === '-c' || args[0] === '--create' || args[0] === '-C') return createAndSwitch(run, args[1], args[2]);
  if (args[0] === '--detach' && args[1]) return switchTo(run, args[1], 'checkout');
  if (!args[0]) fail('fatal: missing branch or commit argument', 'For example: git switch main');
  if (args[0].startsWith('-') && args[0] !== '-') fail(`error: this trainer does not know the option '${args[0]}' for switch`);
  switchTo(run, args[0], 'switch');
}

function checkout(run: Run, args: string[]) {
  const repo = needRepo(run);
  noForce(args);
  if (args[0] === '-b' || args[0] === '-B') return createAndSwitch(run, args[1], args[2]);
  if (!args.length) fail('fatal: missing branch or commit argument', 'For example: git checkout main');
  const names = args.filter((arg) => arg !== '--');
  const isFile = args[0] === '--' || (!repo.branches.has(args[0]) && !resolveCommit(repo, args[0]) && (repo.index.has(args[0]) || args[0] === '.'));
  if (isFile) return restore(run, names);
  if (names.length > 1) fail('fatal: give one branch or commit');
  switchTo(run, args[0], 'checkout');
}

function restore(run: Run, args: string[]) {
  const repo = needRepo(run);
  const names = args.filter((arg) => !arg.startsWith('-'));
  const staged = args.includes('--staged') || args.includes('-S');
  const both = staged && (args.includes('--worktree') || args.includes('-W'));
  const odd = args.find((arg) => arg.startsWith('-') && !['--staged', '-S', '--worktree', '-W', '--'].includes(arg));
  if (odd) fail(`error: this trainer does not know the option '${odd}' for restore`);
  if (!names.length) fail('fatal: you must specify path(s) to restore');
  const old = headTree(repo);
  if (staged) {
    const index = new Map(repo.index);
    for (const name of pick(names, [...new Set([...repo.index.keys(), ...old.keys()])])) {
      const text = old.get(name);
      if (text === undefined) index.delete(name);
      else index.set(name, text);
    }
    setRepo(run, { index });
    if (!both) return;
  }
  const { index, conflicts } = run.world.repo!;
  const files = new Map(run.world.files);
  for (const name of pick(names, [...index.keys()])) {
    if (conflicts.includes(name)) fail(`error: path '${name}' is unmerged`);
    files.set(name, index.get(name)!);
  }
  const lost = changes(run.world.files, files).length;
  setFiles(run, files, true);
  if (lost) run.out.say(`Changes in ${plural(lost, 'file')} discarded. Type "undo" to bring them back.`, 'note');
}

function merge(run: Run, args: string[]) {
  const repo = needRepo(run);
  const { out } = run;
  if (args[0] === '--abort') {
    if (!repo.merging) fail('fatal: There is no merge to abort (MERGE_HEAD missing).');
    const files = new Map(run.world.files);
    for (const [name, text] of repo.merging!.before) {
      if (text === null) files.delete(name);
      else files.set(name, text);
    }
    setFiles(run, files, true);
    setRepo(run, { index: headTree(repo), conflicts: [], merging: null });
    return out.say('Merge stopped. Your files are as they were before it. Type "undo" to get your edited files back.', 'note');
  }
  if (args[0] === '--continue') return commit(run, []);
  if (repo.merging) fail('error: Merging is not possible because you have unmerged files.', 'Finish with "git commit", or stop with "git merge --abort".');
  let message: string | undefined;
  const names: string[] = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-m') message = args[++i];
    else if (args[i].startsWith('-') && !['--no-ff', '--ff', '--no-edit', '--ff-only'].includes(args[i])) fail(`error: this trainer does not know the option '${args[i]}' for merge`);
    else if (!args[i].startsWith('-')) names.push(args[i]);
  }
  if (names.length !== 1) fail(names.length ? 'fatal: this trainer merges one branch at a time' : 'fatal: no branch given', 'For example: git merge add-menu');
  const [name] = names;
  const theirs = resolveCommit(repo, name) ?? fail(`merge: ${name} - not something we can merge`);
  const ours = headCommit(repo) ?? fail('fatal: there is no commit on this branch yet');
  const dirty = changes(ours.tree, repo.index);
  if (ancestors(repo, ours.id).has(theirs.id)) return out.say('Already up to date.');
  const base = mergeBase(repo, ours.id, theirs.id);
  if (base?.id === ours.id && !args.includes('--no-ff')) {
    moveFiles(run, theirs.tree, 'merge');
    setHead(run, theirs.id);
    out.say(`Updating ${short(ours.id)}..${short(theirs.id)}\nFast-forward`);
    return printStat(out, ours.tree, theirs.tree);
  }
  if (args.includes('--ff-only')) fail('fatal: Not possible to fast-forward, aborting.');
  if (dirty.length) fail('error: Your local changes to the following files would be overwritten by merge:', ...list(dirty.map((change) => change.name)), 'Please commit your changes before you merge.', 'Aborting');

  const result = new Map(ours.tree);
  const conflicts: string[] = [];
  const old: Tree = base?.tree ?? new Map();
  for (const file of [...new Set([...old.keys(), ...ours.tree.keys(), ...theirs.tree.keys()])].sort()) {
    const [was, mine, other] = [old.get(file), ours.tree.get(file), theirs.tree.get(file)];
    if (mine === other || other === was) continue;
    if (mine === was) {
      if (other === undefined) result.delete(file);
      else result.set(file, other);
      continue;
    }
    if (mine === undefined || other === undefined) {
      conflicts.push(file);
      result.set(file, (mine ?? other)!);
      const [gone, kept] = mine === undefined ? ['HEAD', name] : [name, 'HEAD'];
      out.say(`CONFLICT (modify/delete): ${file} deleted in ${gone} and modified in ${kept}.  Version ${kept} of ${file} left in tree.`, 'error');
      continue;
    }
    const merged = mergeText(was ?? '', mine, other, 'HEAD', name);
    result.set(file, merged.text);
    out.say(`Auto-merging ${file}`);
    if (!merged.conflicts) continue;
    conflicts.push(file);
    out.say(`CONFLICT (${was === undefined ? 'add/add' : 'content'}): Merge conflict in ${file}`, 'error');
  }
  const { files } = run.world;
  const before = new Map(changes(ours.tree, result).map(({ name }) => [name, files.get(name) ?? null] as const));
  moveFiles(run, result, 'merge');
  const into = currentBranch(repo);
  message ??= `Merge ${repo.branches.has(name) ? 'branch' : 'commit'} '${name}'${into && into !== 'main' ? ` into ${into}` : ''}`;
  if (conflicts.length) {
    const index = new Map(run.world.repo!.index);
    for (const file of conflicts) {
      const mine = ours.tree.get(file);
      if (mine === undefined) index.delete(file);
      else index.set(file, mine);
    }
    setRepo(run, { index, conflicts, merging: { commit: theirs.id, message, before } });
    out.say('Automatic merge failed; fix conflicts and then commit the result.');
    out.say('Open the file, keep the lines you want, delete the marker lines, then use "git add" and "git commit".', 'note');
    throw new GitError('');
  }
  addCommit(run, message, [ours.id, theirs.id], result);
  out.say("Merge made by the 'ort' strategy.");
  if (changes(ours.tree, result).length) printStat(out, ours.tree, result);
}

function diff(run: Run, args: string[]) {
  const repo = needRepo(run);
  const { files } = run.world;
  const staged = args.some((arg) => arg === '--staged' || arg === '--cached');
  const revisions: Commit[] = [];
  const names: string[] = [];
  let namesOnly = false;
  for (const arg of args) {
    if (arg === '--') namesOnly = true;
    else if (arg.startsWith('--') && !['--staged', '--cached', '--stat'].includes(arg)) fail(`error: this trainer does not know the option '${arg}' for diff`);
    else if (arg.startsWith('-')) continue;
    else if (namesOnly || files.has(arg) || repo.index.has(arg)) names.push(arg);
    else if (arg.includes('..')) {
      for (const side of arg.split(/\.{2,3}/)) revisions.push(resolveCommit(repo, side || 'HEAD') ?? fail(`fatal: bad revision '${arg}'`));
    } else if (arg !== '.') revisions.push(resolveCommit(repo, arg) ?? fail(`fatal: ambiguous argument '${arg}': unknown revision or path not in the working tree.`));
  }
  // New files that were never added are not part of the comparison, as in Git.
  const tracked = (base: Tree) => new Map([...files].filter(([name]) => base.has(name) || repo.index.has(name)));
  let before: Tree = repo.index;
  let after: Tree = tracked(repo.index);
  if (revisions.length > 1) [before, after] = [revisions[0].tree, revisions[1].tree];
  else if (staged) [before, after] = [revisions[0]?.tree ?? headTree(repo), repo.index];
  else if (revisions.length) [before, after] = [revisions[0].tree, tracked(revisions[0].tree)];
  if (args.includes('--stat')) {
    if (changes(before, after).length) printStat(run.out, before, after);
  } else printDiff(run.out, before, after, names);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dateText(time: number) {
  const date = new Date(time);
  const two = (value: number) => String(value).padStart(2, '0');
  const clock = [date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(':');
  return `${DAYS[date.getDay()]} ${MONTHS[date.getMonth()]} ${date.getDate()} ${clock} ${date.getFullYear()}`;
}

/** Labels of a commit, with HEAD first, as the log shows them in brackets. */
export function labelsOf(repo: Repo, id: string): string[] {
  const current = currentBranch(repo);
  const names = [...repo.branches].filter(([, at]) => at === id).map(([name]) => name).sort();
  const labels = names.filter((name) => name !== current);
  if (headId(repo) !== id) return labels;
  return [current ? `HEAD -> ${current}` : 'HEAD', ...labels];
}

function log(run: Run, args: string[]) {
  const repo = needRepo(run);
  let most = Infinity;
  const tips: string[] = [];
  const flags = new Set<string>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (/^-\d+$/.test(arg)) most = Number(arg.slice(1));
    else if (/^-n\d+$/.test(arg)) most = Number(arg.slice(2));
    else if (arg === '-n') most = Number(args[++i]) || 0;
    else if (['--oneline', '--graph', '--all', '--decorate'].includes(arg)) flags.add(arg);
    else if (arg.startsWith('-')) fail(`error: this trainer does not know the option '${arg}' for log`, 'Try: git log --oneline --graph --all');
    else tips.push((resolveCommit(repo, arg) ?? fail(`fatal: ambiguous argument '${arg}': unknown revision or path not in the working tree.`)).id);
  }
  if (flags.has('--all')) tips.push(...repo.branches.values());
  const head = headId(repo);
  if (!tips.length && !head) fail(`fatal: your current branch '${currentBranch(repo)}' does not have any commits yet`);
  if (head && (!tips.length || flags.has('--all'))) tips.push(head);
  const shown = new Set(tips.flatMap((tip) => [...ancestors(repo, tip)]));
  const commits = repo.commits.filter((commit) => shown.has(commit.id)).reverse();
  const graph = flags.has('--graph') ? textGraph(commits) : null;
  for (const [i, made] of commits.slice(0, most).entries()) {
    const labels = labelsOf(repo, made.id);
    const marks = labels.length ? ` (${labels.join(', ')})` : '';
    const lead = graph ? graph[i].prefix + ' ' : '';
    const below = graph ? [...graph[i].below] : [];
    const next = () => (graph ? (below.shift() ?? graph[i].rest).padEnd(lead.length) : '');
    if (flags.has('--oneline')) run.out.say(`${lead}${short(made.id)}${marks} ${made.message.split('\n')[0]}`);
    else {
      run.out.say(`${lead}commit ${made.id}${marks}`, 'hunk');
      const rows = [
        ...(made.parents.length > 1 ? ['Merge: ' + made.parents.map(short).join(' ')] : []),
        'Author: You <you@keycraft.local>',
        'Date:   ' + dateText(made.time),
        '',
        ...made.message.split('\n').map((row) => '    ' + row),
        ...(i < Math.min(commits.length, most) - 1 ? [''] : []),
      ];
      for (const row of rows) run.out.say((next() + row).trimEnd());
    }
    if (i < Math.min(commits.length, most) - 1) for (const row of below) run.out.say(row);
  }
}

function removeFiles(run: Run, args: string[], tracked: boolean) {
  const names = args.filter((arg) => !arg.startsWith('-'));
  if (!names.length) fail(tracked ? 'usage: git rm [--cached] <file>...' : 'rm: missing operand');
  if (tracked) {
    const repo = needRepo(run);
    const cached = args.includes('--cached');
    const chosen = pick(names, [...repo.index.keys()]);
    names.splice(0, names.length, ...chosen);
    const edited = chosen.filter((name) => run.world.files.has(name) && run.world.files.get(name) !== headTree(repo).get(name));
    if (!cached && edited.length) fail('error: the following file has local modifications:', ...list(edited), '(use --cached to keep the file)');
    const index = new Map(repo.index);
    for (const name of chosen) index.delete(name);
    setRepo(run, { index, conflicts: repo.conflicts.filter((name) => !chosen.includes(name)) });
    for (const name of chosen) run.out.say(`rm '${name}'`);
    if (cached) return;
  } else for (const name of names) if (!run.world.files.has(name)) fail(`rm: cannot remove '${name}': No such file or directory`);
  const files = new Map(run.world.files);
  for (const name of names) files.delete(name);
  setFiles(run, files, true);
  run.out.say('Type "undo" to bring it back.', 'note');
}

function show(run: Run, args: string[]) {
  const repo = needRepo(run);
  const made = args[0] ? resolveCommit(repo, args[0]) ?? fail(`fatal: ambiguous argument '${args[0]}': unknown revision or path not in the working tree.`) : startPoint(repo, undefined);
  log(run, ['-1', made.id]);
  run.out.say('');
  printDiff(run.out, findCommit(repo, made.parents[0])?.tree ?? new Map(), made.tree, []);
}

const GIT: Record<string, { run: (run: Run, args: string[]) => void; help: string }> = {
  init: { run: init, help: 'start a repository for these files' },
  status: { run: status, help: 'see what changed and what is staged' },
  add: { run: add, help: 'stage files:  git add <file>  or  git add .' },
  commit: { run: commit, help: 'save what is staged:  git commit -m "message"' },
  diff: { run: diff, help: 'see changes line by line;  --staged  for staged ones' },
  log: { run: log, help: 'see the history;  --oneline --graph --all' },
  branch: { run: branch, help: 'list branches, create one, or delete one with -d' },
  switch: { run: doSwitch, help: 'go to a branch;  -c <name>  creates it' },
  checkout: { run: checkout, help: 'older way to switch;  -b <name>  creates a branch' },
  merge: { run: merge, help: 'bring another branch into this one;  --abort  stops' },
  restore: { run: restore, help: 'throw away edits in a file, or unstage it with --staged' },
  show: { run: show, help: 'see one commit and its changes' },
  rm: { run: (run, args) => removeFiles(run, args, true), help: 'delete a file and stage that' },
};
const NOT_HERE: Record<string, string> = {
  push: 'There is no server here to push to: this repository lives only in your browser.',
  pull: 'There is no server here to pull from: this repository lives only in your browser.',
  fetch: 'There is no server here to fetch from: this repository lives only in your browser.',
  clone: 'Nothing can be downloaded here. Start with "git init".',
  remote: 'There are no remotes here: this repository lives only in your browser.',
  config: 'Nothing to set up here: commits are signed "You".',
  rebase: 'Rebase is not part of this trainer. Use "git merge".',
  reset: 'Reset is not part of this trainer. To unstage, use "git restore --staged <file>".',
  stash: 'Stash is not part of this trainer. Commit your changes on a branch instead.',
  revert: 'Revert is not part of this trainer.',
  tag: 'Tags are not part of this trainer.',
};

const SHELL_HELP = [
  ['ls', 'list the files'],
  ['cat <file>', 'print a file'],
  ['echo "text" > <file>', 'write a file;  >>  adds a line'],
  ['touch <file>', 'create an empty file'],
  ['rm <file>', 'delete a file'],
  ['undo', 'take back the last command that replaced or deleted files'],
  ['clear', 'empty this screen'],
];

export const COMMANDS = ['help', 'ls', 'cat', 'echo', 'touch', 'rm', 'undo', 'clear', 'git'];
export const GIT_COMMANDS = Object.keys(GIT);

/** The closest known word, for a typing mistake of one or two letters. */
function closest(word: string, known: string[]): string | undefined {
  const distance = (a: string, b: string) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  };
  const [best] = known.map((name) => ({ name, off: distance(word.slice(0, 20), name) })).sort((a, b) => a.off - b.off);
  return best && best.off <= Math.min(2, word.length - 1) ? best.name : undefined;
}

interface Word {
  text: string;
  /** Written with quotes, so it is text even when it looks like a sign. */
  quoted: boolean;
}

/** Splits a line the way a shell does, with quotes, backslashes, > and &&. */
function splitWords(line: string): Word[] {
  const words: Word[] = [];
  let word: Word | null = null;
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quote) {
      if (char === quote) quote = '';
      else if (char === '\\' && quote === '"' && '"\\$`'.includes(line[i + 1] ?? ' ')) word!.text += line[++i];
      else word!.text += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      word ??= { text: '', quoted: true };
      word.quoted = true;
    } else if (/\s/.test(char)) {
      if (word) words.push(word);
      word = null;
    } else if (char === '>' || line.startsWith('&&', i) || char === ';' || char === '|') {
      if (word) words.push(word);
      word = null;
      const sign = line.startsWith('>>', i) || line.startsWith('&&', i) ? line.slice(i, i + 2) : char;
      words.push({ text: sign, quoted: false });
      i += sign.length - 1;
    } else {
      word ??= { text: '', quoted: false };
      word.text += char === '\\' && i + 1 < line.length ? line[++i] : char;
    }
  }
  if (quote) fail(`error: a ${quote === '"' ? 'double' : 'single'} quote is not closed`);
  if (word) words.push(word);
  return words;
}

function runShell(run: Run, words: Word[]) {
  const { out } = run;
  const [name, ...args] = words.map((word) => word.text);
  const arrow = words.findIndex((word) => !word.quoted && (word.text === '>' || word.text === '>>'));
  const sign = words.find((word) => !word.quoted && (word.text === '|' || word.text === ';'));
  if (sign) fail(`error: "${sign.text}" is not supported here`, 'Type one command per line, or join two with &&.');
  if (arrow >= 0 && name !== 'echo') fail('error: only echo can write to a file here');
  switch (name) {
    case 'help':
      out.say('This terminal runs a small practice Git inside the page. Nothing here touches your computer or the internet.', 'note');
      out.say('It works on the files in the editor: edit one, then type "git status".', 'note');
      out.say('\nFiles', 'strong');
      for (const [usage, text] of SHELL_HELP) out.say(`  ${usage.padEnd(22)} ${text}`);
      out.say('\nGit', 'strong');
      for (const [key, { help }] of Object.entries(GIT)) out.say(`  ${('git ' + key).padEnd(22)} ${help}`);
      return;
    case 'ls': {
      const names = [...run.world.files.keys()].sort();
      if (args.some((arg) => /^-\w*a/.test(arg)) && run.world.repo) names.unshift('.git');
      return out.say(args.some((arg) => /^-\w*l/.test(arg)) ? names.join('\n') : names.join('  '));
    }
    case 'cat':
      if (!args.length) fail('cat: name a file', `Files here: ${[...run.world.files.keys()].join(', ')}`);
      for (const file of args) {
        const text = run.world.files.get(file) ?? fail(`cat: ${file}: No such file or directory`);
        if (text) out.say(text.replace(/\n$/, ''));
      }
      return;
    case 'touch':
    case 'echo': {
      const writes = name === 'echo' && arrow >= 0;
      if (name === 'echo' && !writes) return out.say(args.join(' '));
      const targets = writes ? args.slice(arrow) : args;
      if (targets.length !== 1) fail(writes ? 'error: give one file name after the arrow' : 'touch: give one file name');
      const [file] = targets;
      const old = run.world.files.get(file);
      if (old === undefined) {
        const problem = run.rules.nameProblem(file, [...run.world.files.keys()]);
        if (problem) fail(`${name}: ${file}: ${problem}`);
      } else if (name === 'touch') return;
      const line = writes ? args.slice(0, arrow - 1).join(' ') + '\n' : '';
      const adds = writes && words[arrow].text === '>>' && old;
      const text = adds ? old + (old.endsWith('\n') ? '' : '\n') + line : line;
      if (text.length > MAX_FILE) fail(`${name}: the file would be too large`);
      setFiles(run, new Map(run.world.files).set(file, text), true);
      if (old && !adds) out.say(`${file} was replaced. Type "undo" to bring the old text back.`, 'note');
      return;
    }
    case 'clear':
      return;
    case 'rm':
      if (args.includes('.git')) {
        const repo = run.world.repo ?? fail("rm: cannot remove '.git': No such file or directory");
        run.world = { ...run.world, repo: null, undo: { command: run.command, files: new Map(), repo } };
        return out.say('The history is deleted. Your files are still here. Type "undo" to bring the history back.', 'note');
      }
      return removeFiles(run, args, false);
    case 'undo': {
      const { undo } = run.world;
      if (!undo) return out.say('There is nothing to undo.');
      if (undo.repo) {
        run.world = { ...run.world, repo: undo.repo, undo: null };
        return out.say('The history is back.', 'note');
      }
      const files = new Map(run.world.files);
      for (const [file, text] of undo.files) {
        if (text === null) files.delete(file);
        else files.set(file, text);
      }
      setFiles(run, files, true);
      return out.say(`Undone: ${undo.command}. The files are back, and history was not changed. Type "undo" again to redo it.`, 'note');
    }
    case 'git': {
      const [verb, ...rest] = args;
      if (!verb || verb === 'help' || verb === '--help') {
        for (const [key, { help }] of Object.entries(GIT)) out.say(`  ${('git ' + key).padEnd(14)} ${help}`);
        return;
      }
      if (verb === '--version' || verb === 'version') return out.say('git version 2.0 (KeyCraft practice Git)');
      if (Object.hasOwn(NOT_HERE, verb)) fail(NOT_HERE[verb]);
      if (Object.hasOwn(GIT, verb)) return GIT[verb].run(run, rest);
      const near = closest(verb, GIT_COMMANDS);
      return fail(`git: '${verb}' is not a git command. See 'git --help'.`, near ? `\nThe most similar command is\n\t${near}` : '');
    }
    case 'cd':
    case 'mkdir':
      return fail(`${name}: there are no folders here, only the files in the editor`);
    default: {
      const near = Object.hasOwn(GIT, name) ? 'git ' + name : closest(name, COMMANDS);
      fail(`${name}: command not found`, near ? `Did you mean "${near}"? Type "help" for the list.` : 'Type "help" for the list of commands.');
    }
  }
}

/** Runs one typed line. The world that goes in is never changed; the result carries the new one. */
export function runLine(world: World, line: string, rules: Rules, now = Date.now()): Result {
  const out = new Printer();
  let current = world;
  try {
    if (line.length > MAX_LINE) fail(`error: a line can have at most ${MAX_LINE} characters`);
    const words = splitWords(line.trim());
    const parts: Word[][] = [[]];
    for (const word of words) {
      if (!word.quoted && word.text === '&&') parts.push([]);
      else parts.at(-1)!.push(word);
    }
    if (parts.length > 1 && parts.some((part) => !part.length)) fail('error: && needs a command on both sides');
    for (const part of parts) {
      if (!part.length) continue;
      const run: Run = { world: current, rules, out, now, command: part.map((word) => word.text).join(' ') };
      try {
        runShell(run, part);
        current = run.world;
      } catch (error) {
        // Only a merge with conflicts stops with an error and still changes something.
        if (error instanceof GitError && !error.message && run.world.repo?.merging) current = run.world;
        throw error;
      }
    }
    return { world: current, output: out.lines, ok: true };
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    if (error.message) out.say(error.message, 'error');
    for (const hint of error.hints) if (hint) out.say(hint);
    return { world: current, output: out.lines, ok: false };
  }
}

/** Completes the last word of a line. Returns the new line, or null when there is no single way on. */
export function completeLine(world: World, line: string): string | null {
  const words = line.split(' ');
  const last = words.at(-1)!;
  const [first, verb] = words;
  let choices: string[];
  if (words.length === 1) choices = COMMANDS;
  else if (first === 'git' && words.length === 2) choices = GIT_COMMANDS;
  else {
    const branches = [...(world.repo?.branches.keys() ?? [])];
    const files = [...new Set([...world.files.keys(), ...(world.repo?.index.keys() ?? [])])];
    if (first !== 'git') choices = files;
    else if (['switch', 'merge', 'branch'].includes(verb)) choices = branches;
    else if (['checkout', 'log', 'diff', 'show'].includes(verb)) choices = [...branches, ...files];
    else choices = files;
  }
  const fits = last ? choices.filter((choice) => choice.startsWith(last)) : [];
  if (!fits.length) return null;
  let shared = fits[0];
  while (!fits.every((choice) => choice.startsWith(shared))) shared = shared.slice(0, -1);
  if (shared === last && fits.length > 1) return null;
  return [...words.slice(0, -1), shared].join(' ') + (fits.length === 1 ? ' ' : '');
}
