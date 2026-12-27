import { MAX_BRANCHES, MAX_COMMITS, MAX_HISTORY_TEXT, type Commit, type Repo, type Tree, type World } from '@/components/ide/virtualGit';

/** One repository per IDE language, plus the practice of the Git missions. */
export interface GitSave {
  repos: Record<string, Repo>;
  /** Unfinished practice: which mission, or "free", with its own files. */
  practice: { id: string; world: World } | null;
  done: string[];
}

export const GIT_KEY = 'keycraft-ide-git-v1';
const FORMAT = 1;
export const emptyGitSave = (): GitSave => ({ repos: {}, practice: null, done: [] });

/** Commits share most of their files, so every text is written once and named by its number. */
function packRepo(repo: Repo) {
  const texts: string[] = [];
  const numbers = new Map<string, number>();
  const pack = (tree: Tree) =>
    [...tree].map(([name, text]) => {
      if (!numbers.has(text)) numbers.set(text, texts.push(text) - 1);
      return [name, numbers.get(text)!] as const;
    });
  return {
    commits: repo.commits.map(({ id, parents, message, time, tree }) => ({ id, parents, message, time, tree: pack(tree) })),
    branches: [...repo.branches],
    head: repo.head,
    index: pack(repo.index),
    conflicts: repo.conflicts,
    merging: repo.merging && { ...repo.merging, before: [...repo.merging.before] },
    texts,
  };
}

const NAME = /^\w[\w.-]{0,79}$/;
const ID = /^[0-9a-f]{40}$/;
const BRANCH = /^[A-Za-z0-9_][\w./-]{0,59}$/;
const isText = (value: unknown): value is string => typeof value === 'string';
class Bad extends Error {}
const check = (fine: unknown) => {
  if (!fine) throw new Bad();
};

/** Reads what packRepo wrote. Anything that does not fit together throws, and the caller drops the repository. */
function unpackRepo(data: any): Repo {
  const texts: unknown[] = data.texts;
  check(Array.isArray(texts) && texts.every(isText));
  check((texts as string[]).reduce((sum, text) => sum + text.length, 0) <= MAX_HISTORY_TEXT * 2);
  const tree = (list: unknown): Tree => {
    check(Array.isArray(list) && list.length <= 200);
    return new Map((list as [unknown, number][]).map(([name, number]) => {
      check(isText(name) && NAME.test(name) && isText(texts[number]));
      return [name as string, texts[number] as string];
    }));
  };
  check(Array.isArray(data.commits) && data.commits.length <= MAX_COMMITS && Array.isArray(data.branches) && data.branches.length <= MAX_BRANCHES);
  const known = new Set<string>();
  const commits: Commit[] = data.commits.map((raw: any) => {
    const { id, parents, message, time } = raw;
    check(isText(id) && ID.test(id) && !known.has(id) && isText(message) && message.length <= 1000 && Number.isFinite(time) && Math.abs(time) < 8e15);
    // Parents have to come first, which also rules out a history that runs in a circle.
    check(Array.isArray(parents) && parents.length <= 2 && parents.every((parent: string) => known.has(parent)));
    known.add(id);
    return { id, parents: [...parents], message, time, tree: tree(raw.tree) };
  });
  const branches = new Map<string, string>(data.branches);
  for (const [name, id] of branches) check(isText(name) && BRANCH.test(name) && known.has(id));
  const { head } = data;
  check(head && ((isText(head.branch) && BRANCH.test(head.branch)) || known.has(head.commit)));
  check(Array.isArray(data.conflicts) && data.conflicts.length <= 200 && data.conflicts.every((name: unknown) => isText(name) && NAME.test(name)));
  const { merging } = data;
  if (merging) {
    check(known.has(merging.commit) && isText(merging.message) && Array.isArray(merging.before));
    for (const [name, text] of merging.before) check(isText(name) && NAME.test(name) && (text === null || isText(text)));
  }
  return {
    commits,
    branches,
    head: isText(head.branch) ? { branch: head.branch } : { commit: head.commit },
    index: tree(data.index),
    conflicts: data.conflicts,
    merging: merging ? { commit: merging.commit, message: merging.message, before: new Map(merging.before) } : null,
  };
}

function attempt<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}

/** Reads the saved histories. A damaged one is left out and the rest still loads. */
export function loadGit(languages: string[]): GitSave {
  const save = emptyGitSave();
  const data = attempt(() => JSON.parse(window.localStorage.getItem(GIT_KEY) ?? 'null'));
  if (!data || typeof data !== 'object' || data.format !== FORMAT) return save;
  for (const language of languages) {
    const raw = data.repos && typeof data.repos === 'object' && Object.hasOwn(data.repos, language) ? data.repos[language] : null;
    const repo = raw && attempt(() => unpackRepo(raw));
    if (repo) save.repos[language] = repo;
  }
  if (Array.isArray(data.done)) save.done = data.done.filter((id: unknown) => isText(id) && id.length < 30).slice(0, 20);
  save.practice = data.practice
    ? attempt(() => {
        const { id, files, repo } = data.practice;
        check(isText(id) && id.length < 30 && Array.isArray(files) && files.length > 0 && files.length <= 20);
        for (const [name, text] of files) check(isText(name) && NAME.test(name) && isText(text) && text.length <= MAX_HISTORY_TEXT);
        return { id, world: { files: new Map<string, string>(files), repo: repo ? unpackRepo(repo) : null, undo: null } };
      })
    : null;
  return save;
}

/** Returns false when the browser refuses the write, for example because storage is full. */
export function saveGit(save: GitSave): boolean {
  try {
    const { practice } = save;
    window.localStorage.setItem(
      GIT_KEY,
      JSON.stringify({
        format: FORMAT,
        repos: Object.fromEntries(Object.entries(save.repos).map(([language, repo]) => [language, packRepo(repo)])),
        practice: practice && { id: practice.id, files: [...practice.world.files], repo: practice.world.repo && packRepo(practice.world.repo) },
        done: save.done,
      })
    );
    return true;
  } catch {
    return false;
  }
}
