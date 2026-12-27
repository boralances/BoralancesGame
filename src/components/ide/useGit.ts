import { useCallback, useEffect, useRef, useState } from 'react';
import { FREE_PRACTICE, MISSIONS, PRACTICE_RULES, startPractice } from '@/components/ide/gitMissions';
import { emptyGitSave, loadGit, saveGit, type GitSave } from '@/components/ide/gitStore';
import { runLine, type OutputLine, type Rules, type Tree, type World } from '@/components/ide/virtualGit';

const SAVE_DELAY_MS = 400;
const MAX_LINES = 600;

export interface TerminalLine extends OutputLine {
  id: number;
  /** Set on a line the user typed: the branch or folder shown before it. */
  prompt?: string;
}

interface Project {
  /** One repository per language workspace. */
  id: string;
  files: Tree;
  rules: Rules;
  /** Puts the files a command produced into the editor. */
  replaceFiles: (files: Tree) => void;
}

const LANGUAGES = ['web', 'python', 'go', 'cpp'];
const withMissionDone = (save: GitSave): GitSave => {
  const { practice, done } = save;
  const mission = MISSIONS.find(({ id }) => id === practice?.id);
  if (!mission || done.includes(mission.id) || !mission.goals.every((goal) => goal.met(practice!.world))) return save;
  return { ...save, done: [...done, mission.id] };
};

export const promptOf = ({ repo }: World) => (!repo ? '~' : 'branch' in repo.head ? repo.head.branch : repo.head.commit.slice(0, 7));

export function useGit(project: Project) {
  const [save, setSave] = useState<GitSave>(emptyGitSave);
  const [practicing, setPracticing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [lines, setLines] = useState<TerminalLine[]>([]);
  const [undos, setUndos] = useState<Record<string, World['undo']>>({});
  const nextId = useRef(0);
  const saved = useRef(save);
  const latest = useRef(save);
  latest.current = save;

  useEffect(() => {
    const stored = loadGit(LANGUAGES);
    const loaded = { ...stored, done: MISSIONS.map(({ id }) => id).filter((id) => stored.done.includes(id)) };
    saved.current = loaded;
    setSave(loaded);
  }, []);
  const flush = useCallback(() => {
    if (saved.current === latest.current) return;
    const ok = saveGit(latest.current);
    if (ok) saved.current = latest.current;
    setFailed(!ok);
  }, []);
  useEffect(() => {
    const timer = setTimeout(flush, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [save, flush]);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  const practice = practicing ? save.practice : null;
  const world: World = practice?.world ?? { files: project.files, repo: save.repos[project.id] ?? null, undo: undos[project.id] ?? null };

  const print = (added: Omit<TerminalLine, 'id'>[]) =>
    setLines((old) => [...old, ...added.map((line) => ({ ...line, id: nextId.current++ }))].slice(-MAX_LINES));

  const run = (line: string) => {
    if (line.trim() === 'clear') return setLines([]);
    const result = runLine(world, line, practice ? PRACTICE_RULES : project.rules);
    print([{ text: line, tone: 'plain', prompt: promptOf(world) }, ...result.output]);
    if (practice) return setSave((old) => withMissionDone({ ...old, practice: { id: practice.id, world: result.world } }));
    const { files, repo, undo } = result.world;
    if (files !== project.files) project.replaceFiles(files);
    if (undo !== world.undo) setUndos((old) => ({ ...old, [project.id]: undo }));
    if (repo !== world.repo)
      setSave((old) => {
        const { [project.id]: _, ...others } = old.repos;
        return { ...old, repos: repo ? { ...others, [project.id]: repo } : others };
      });
  };

  /** Opens a mission or the free practice. An unfinished one goes on where it was, unless `fresh` is set. */
  const openPractice = (id: string, fresh = false) => {
    if (fresh || save.practice?.id !== id) {
      const start = startPractice(id);
      if (!start) return;
      setSave((old) => ({ ...old, practice: { id, world: start } }));
    }
    setPracticing(true);
    const title = MISSIONS.find((mission) => mission.id === id)?.title ?? 'Free practice';
    print([{ text: `${title}. These are practice files; your project is not touched.`, tone: 'note' }]);
  };
  const closePractice = () => {
    if (!practicing) return;
    setPracticing(false);
    print([{ text: 'Back to your project files.', tone: 'note' }]);
  };
  const editPractice = (name: string, content: string) =>
    setSave((old) => {
      if (!old.practice) return old;
      const { id, world: now } = old.practice;
      return withMissionDone({ ...old, practice: { id, world: { ...now, files: new Map(now.files).set(name, content) } } });
    });

  return { world, lines, run, failed, practice, waiting: save.practice?.id ?? null, done: save.done, openPractice, closePractice, editPractice };
}

export type Git = ReturnType<typeof useGit>;
export { FREE_PRACTICE };
