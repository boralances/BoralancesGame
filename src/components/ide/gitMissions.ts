import { ancestors, currentBranch, emptyWorld, headCommit, isClean, runLine, statusOf, type Commit, type Repo, type Rules, type World } from '@/components/ide/virtualGit';

export interface Goal {
  text: string;
  /** Looks only at the files and the history, so any way of getting there counts. */
  met: (world: World) => boolean;
}
export interface Mission {
  id: string;
  title: string;
  intro: string;
  /** What to type, in order. */
  steps: string[];
  hint: string;
  goals: Goal[];
  start: () => World;
}

/** Practice files are plain text, so nothing about a programming language gets in the way. */
export const PRACTICE_RULES: Rules = {
  maxFiles: 20,
  nameProblem: (name) => (/^\w[\w-]{0,30}\.(txt|md)$/.test(name) ? null : 'use letters and numbers, and end the name with .txt or .md'),
};

const MENU = 'CAFE MENU\n\nSoup - 5\nBread - 2\nSalad - 6\n\nOpen every day\n';

/** Builds a starting point with the same commands a learner would type. */
function continued(world: World, lines: string[]): World {
  let current = world;
  for (const line of lines) {
    const result = runLine(current, line, PRACTICE_RULES, 0);
    if (!result.ok) throw Error(`${line}: ${result.output.map((row) => row.text).join('\n')}`);
    current = { ...result.world, undo: null };
  }
  return current;
}
const prepared = (files: [string, string][], lines: string[] = []) => continued(emptyWorld(files), lines);
const edited = (world: World, name: string, change: (text: string) => string): World => ({
  ...world,
  files: new Map(world.files).set(name, change(world.files.get(name)!)),
});

const withRepo = (test: (repo: Repo, world: World) => boolean) => (world: World) => !!world.repo && test(world.repo, world);
const tipOf = (repo: Repo, branch: string) => repo.commits.find((commit) => commit.id === repo.branches.get(branch));
const contains = (repo: Repo, branch: string, id: string | undefined) => !!id && ancestors(repo, repo.branches.get(branch)).has(id);
const byMessage = (repo: Repo, message: string) => repo.commits.find((commit) => commit.message === message);
/** Text a commit has that its parent does not. */
const differs = (repo: Repo, commit: Commit | undefined, name: string) =>
  !!commit && commit.tree.get(name) !== repo.commits.find((other) => other.id === commit.parents[0])?.tree.get(name);
const hasMarkers = (text: string | undefined) => /^(<{7}|={7}|>{7})/m.test(text ?? '');

export const MISSIONS: Mission[] = [
  {
    id: 'first-commit',
    title: 'Your first commit',
    intro: 'A commit is a saved point you can always come back to. Git saves only what you stage first with "git add".',
    steps: ['git init', 'git status', 'git add menu.txt', 'git commit -m "Add menu"'],
    hint: 'Type "git init", then "git add menu.txt", then git commit -m "Add menu". Use "git status" between the steps to see what changed.',
    start: () => prepared([['menu.txt', MENU]]),
    goals: [
      { text: 'Start a repository', met: (world) => !!world.repo },
      { text: 'Stage menu.txt', met: withRepo((repo) => repo.index.has('menu.txt')) },
      { text: 'Commit it with a message', met: withRepo((repo) => !!headCommit(repo)?.tree.has('menu.txt')) },
    ],
  },
  {
    id: 'stage-and-diff',
    title: 'Look before you save',
    intro: 'Two files are changed, but only the menu is ready. Read the changes, then commit the menu and leave the notes for later.',
    steps: ['git status', 'git diff', 'git add menu.txt', 'git diff --staged', 'git commit -m "Add tea"'],
    hint: '"git add menu.txt" stages one file, while "git add ." stages all of them. If the notes got staged too, use "git restore --staged notes.txt".',
    start: () => {
      const world = prepared([['menu.txt', MENU], ['notes.txt', 'Call the baker\n']], ['git init', 'git add .', 'git commit -m "Add menu and notes"']);
      return edited(edited(world, 'menu.txt', (text) => text.replace('Salad - 6\n', 'Salad - 6\nTea - 2\n')), 'notes.txt', (text) => text + 'Unfinished idea: pizza?\n');
    },
    goals: [
      {
        text: 'Stage menu.txt, but not notes.txt',
        met: withRepo((repo, world) => {
          const { staged } = statusOf(repo, world.files);
          return (staged.length === 1 && staged[0].name === 'menu.txt') || (repo.commits.length > 1 && differs(repo, headCommit(repo), 'menu.txt'));
        }),
      },
      {
        text: 'Commit only the menu',
        met: withRepo((repo) => repo.commits.length > 1 && differs(repo, headCommit(repo), 'menu.txt') && !repo.commits.slice(1).some((commit) => differs(repo, commit, 'notes.txt'))),
      },
      {
        text: 'Keep the change in notes.txt uncommitted',
        met: withRepo((repo, world) => repo.commits.length > 1 && world.files.has('notes.txt') && world.files.get('notes.txt') !== headCommit(repo)?.tree.get('notes.txt')),
      },
    ],
  },
  {
    id: 'branch-and-switch',
    title: 'Try an idea on a branch',
    intro: 'A branch is a separate line of work. Try a dessert on its own branch, then switch back and see that main did not change.',
    steps: ['git switch -c dessert', 'echo "Cake - 4" >> menu.txt', 'git add menu.txt', 'git commit -m "Add cake"', 'git switch main', 'cat menu.txt'],
    hint: '"git switch -c dessert" creates the branch and moves to it. You can also change menu.txt in the editor. Commit before you switch back.',
    start: () => prepared([['menu.txt', MENU]], ['git init', 'git add .', 'git commit -m "Add menu"']),
    goals: [
      { text: 'Create the branch dessert', met: withRepo((repo) => repo.branches.has('dessert')) },
      {
        text: 'Commit a change to menu.txt on dessert',
        met: withRepo((repo) => !!tipOf(repo, 'dessert') && !contains(repo, 'main', tipOf(repo, 'dessert')!.id) && tipOf(repo, 'dessert')!.tree.get('menu.txt') !== tipOf(repo, 'main')?.tree.get('menu.txt')),
      },
      {
        text: 'Switch back to main',
        met: withRepo((repo) => currentBranch(repo) === 'main' && !!tipOf(repo, 'dessert') && !contains(repo, 'main', tipOf(repo, 'dessert')!.id)),
      },
    ],
  },
  {
    id: 'merge',
    title: 'Bring branches together',
    intro: 'The branches drinks and hours are finished. Nothing happened on main since drinks began, so Git only moves main forward. The second merge joins two lines of work and makes a merge commit.',
    steps: ['git log --oneline --graph --all', 'git merge drinks', 'git merge hours', 'git log --oneline --graph --all', 'git branch -d drinks'],
    hint: 'Stay on main and type "git merge drinks", then "git merge hours". The graph shows how the lines join.',
    start: () => {
      let world = prepared([['menu.txt', MENU]], ['git init', 'git add .', 'git commit -m "Add menu"', 'git branch hours', 'git switch -c drinks']);
      world = continued(edited(world, 'menu.txt', (text) => text.replace('CAFE MENU\n', 'CAFE MENU\n\nCoffee - 3\nTea - 2\n')), ['git add .', 'git commit -m "Add drinks"', 'git switch hours']);
      return continued(edited(world, 'menu.txt', (text) => text.replace('Open every day', 'Open 8:00 to 18:00')), ['git add .', 'git commit -m "Add opening hours"', 'git switch main']);
    },
    goals: [
      { text: 'Merge drinks into main', met: withRepo((repo) => contains(repo, 'main', byMessage(repo, 'Add drinks')?.id)) },
      { text: 'Merge hours into main', met: withRepo((repo) => contains(repo, 'main', byMessage(repo, 'Add opening hours')?.id)) },
      {
        text: 'Have a merge commit with both changes',
        met: withRepo((repo) => {
          const menu = tipOf(repo, 'main')?.tree.get('menu.txt') ?? '';
          return menu.includes('Coffee') && menu.includes('8:00') && repo.commits.some((commit) => commit.parents.length === 2 && contains(repo, 'main', commit.id));
        }),
      },
    ],
  },
  {
    id: 'conflict',
    title: 'Solve a conflict',
    intro: 'main and sale both changed the price of the soup. Git cannot know which one is right, so it asks you.',
    steps: ['git merge sale', 'git status', 'Edit menu.txt: keep one soup line and delete the lines with <<<<<<<, ======= and >>>>>>>', 'git add menu.txt', 'git commit -m "Merge sale"'],
    hint: 'Open menu.txt in the editor. Above ======= is the line from main, below it the line from sale. Keep one line, delete the three marker lines, then add and commit. "git merge --abort" starts over.',
    start: () => {
      let world = prepared([['menu.txt', MENU]], ['git init', 'git add .', 'git commit -m "Add menu"', 'git switch -c sale']);
      world = continued(edited(world, 'menu.txt', (text) => text.replace('Soup - 5', 'Soup - 3')), ['git add .', 'git commit -m "Put soup on sale"', 'git switch main']);
      return continued(edited(world, 'menu.txt', (text) => text.replace('Soup - 5', 'Soup - 7')), ['git add .', 'git commit -m "Raise soup price"']);
    },
    goals: [
      { text: 'Start merging sale into main', met: withRepo((repo) => !!repo.merging || contains(repo, 'main', byMessage(repo, 'Put soup on sale')?.id)) },
      {
        text: 'Keep one soup line and remove the markers',
        met: withRepo((repo, world) => {
          const menu = world.files.get('menu.txt');
          const started = !!repo.merging || contains(repo, 'main', byMessage(repo, 'Put soup on sale')?.id);
          return started && !hasMarkers(menu) && menu?.match(/^Soup - /gm)?.length === 1;
        }),
      },
      {
        text: 'Commit the merge',
        met: withRepo((repo, world) => {
          const tip = tipOf(repo, 'main');
          return contains(repo, 'main', byMessage(repo, 'Put soup on sale')?.id) && !repo.merging && !hasMarkers(tip?.tree.get('menu.txt')) && isClean(repo, world.files);
        }),
      },
    ],
  },
];

export const FREE_PRACTICE = 'free';
/** The files a practice begins with, or null when there is no such practice. */
export function startPractice(id: string): World | null {
  if (id === FREE_PRACTICE) return prepared([['menu.txt', MENU], ['notes.txt', 'Try anything here.\n']]);
  return MISSIONS.find((mission) => mission.id === id)?.start() ?? null;
}
