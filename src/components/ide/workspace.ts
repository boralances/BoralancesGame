import type { CodingLanguage } from '@/store/useGameStore';

export interface IdeFile {
  name: string;
  monacoLang: string;
  content: string;
}
export type Workspace = Record<CodingLanguage, IdeFile[]>;

export const WORKSPACE_KEY = 'keycraft-ide-workspace-v1';
/** Drafts written by earlier releases. Read once for import, never deleted. */
export const LEGACY_DRAFT_KEY = 'keycraft.ide.files.v1';

const FORMAT = 2;
const LANGUAGES: CodingLanguage[] = ['web', 'python', 'go', 'cpp'];

/** Written by other Studio pages: one file to open the next time the IDE loads. */
export const HANDOFF_KEY = 'keycraft-ide-handoff-v1';

/** File endings each workspace accepts, with their Monaco language. The first one is the default. */
const EXTENSIONS: Record<CodingLanguage, Record<string, string>> = {
  web: { js: 'javascript', html: 'html', css: 'css' },
  python: { py: 'python' },
  go: { go: 'go' },
  cpp: { cpp: 'cpp' },
};
const MAX_NAME = 40;
export const MAX_FILES = 20;
const MAX_CONTENT = 500_000;

const extensionOf = (name: string) => name.split('.').at(-1)?.toLowerCase() ?? '';
const takes = (lang: CodingLanguage, name: string) => Object.hasOwn(EXTENSIONS[lang], extensionOf(name));

export function makeFile(lang: CodingLanguage, name: string, content = ''): IdeFile {
  return { name, content, monacoLang: EXTENSIONS[lang][extensionOf(name)] };
}

/** Adds the usual ending when the user leaves it out. */
export function completeName(lang: CodingLanguage, typed: string): string {
  const name = typed.trim();
  return !name || name.includes('.') ? name : `${name}.${Object.keys(EXTENSIONS[lang])[0]}`;
}

/** Says why a name cannot be used, or returns null when it can. */
export function nameProblem(lang: CodingLanguage, name: string, others: string[]): string | null {
  if (!name) return 'Type a file name.';
  if (name.length > MAX_NAME) return `Use at most ${MAX_NAME} characters.`;
  if (!/^\w[\w.-]*$/.test(name)) return 'Use letters, numbers, dots, dashes and underscores.';
  if (!takes(lang, name)) return `End the name with ${Object.keys(EXTENSIONS[lang]).map((e) => '.' + e).join(', ')}.`;
  if (others.some((other) => other.toLowerCase() === name.toLowerCase())) return `${name} already exists.`;
  return null;
}

export const isFull = (files: IdeFile[]) => files.length >= MAX_FILES;

/** The name itself when it is free, otherwise the same name with a number. */
export function freeName(name: string, others: string[]): string {
  const taken = new Set(others.map((other) => other.toLowerCase()));
  const dot = name.lastIndexOf('.');
  let result = name;
  for (let n = 2; taken.has(result.toLowerCase()); n++) result = `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
  return result;
}

/** Older releases shipped a C++ starter that cannot run here. It is a starter, not a user's draft. */
const isRetiredStarter = (lang: CodingLanguage, starter: string, content: string) =>
  lang === 'cpp' &&
  content ===
    starter.replace(
      '    return 0;',
      '    UE_LOG(LogTemp, Warning, TEXT("Unreal C++ Actor Ready!"));\n    return 0;'
    );

function readRecord(key: string): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Finds the saved text of one file, or undefined when the entry is absent or malformed. */
function savedContent(saved: unknown, name: string): string | undefined {
  if (!Array.isArray(saved)) return undefined;
  const content = saved.find((file) => file?.name === name)?.content;
  return typeof content === 'string' ? content : undefined;
}

export function cloneWorkspace(files: Workspace): Workspace {
  const copy = {} as Workspace;
  for (const lang of LANGUAGES) copy[lang] = files[lang].map((file) => ({ ...file }));
  return copy;
}

/** The files of one language as this release saves them, or null when the entry cannot be used. */
function savedFiles(lang: CodingLanguage, saved: unknown): IdeFile[] | null {
  if (!Array.isArray(saved)) return null;
  const files: IdeFile[] = [];
  for (const entry of saved) {
    const { name, content } = entry ?? {};
    if (typeof name !== 'string' || typeof content !== 'string') continue;
    if (nameProblem(lang, name, files.map((file) => file.name))) continue;
    files.push(makeFile(lang, name, content));
  }
  return files.length ? files : null;
}

/**
 * Saves with a format number hold the exact list of files, so a deleted starter stays deleted.
 * Before that, every file falls back on its own: current workspace, then old drafts, then the starter.
 */
export function loadWorkspace(starters: Workspace): Workspace {
  const current = readRecord(WORKSPACE_KEY);
  const legacy = readRecord(LEGACY_DRAFT_KEY);
  const restored = cloneWorkspace(starters);
  for (const lang of LANGUAGES) {
    const exact = current.format === FORMAT ? savedFiles(lang, current[lang]) : null;
    if (exact) {
      restored[lang] = exact;
      continue;
    }
    for (const file of restored[lang]) {
      const old = savedContent(legacy[lang], file.name);
      const draft = old !== undefined && !isRetiredStarter(lang, file.content, old) ? old : undefined;
      file.content = savedContent(current[lang], file.name) ?? draft ?? file.content;
    }
  }
  return restored;
}

/** Returns false when the browser refuses the write, for example when storage is full or blocked. */
export function saveWorkspace(files: Workspace): boolean {
  try {
    const data: Record<string, unknown> = { format: FORMAT };
    for (const lang of LANGUAGES) {
      data[lang] = files[lang].map(({ name, content }) => ({ name, content }));
    }
    window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export interface Handoff {
  lang: CodingLanguage;
  name: string;
  content: string;
  /** Go on with the file of this name when there is one, whatever is in it by now. */
  reopen?: boolean;
}

/** Reads the file another page left for the IDE and removes it. Returns null when there is none or it is unusable. */
export function takeHandoff(): Handoff | null {
  const { lang, name, content, reopen } = readRecord(HANDOFF_KEY);
  try {
    window.localStorage.removeItem(HANDOFF_KEY);
  } catch {
    // Storage is blocked, so nothing could have been left here either.
  }
  const known = LANGUAGES.find((id) => id === lang);
  if (!known || typeof content !== 'string' || content.length > MAX_CONTENT) return null;
  const base = (typeof name === 'string' ? name : '').split(/[\\/]/).at(-1)!;
  const clean = base.replace(/[^\w.-]+/g, '_').replace(/^[^A-Za-z0-9_]+/, '');
  const ending = takes(known, clean) ? extensionOf(clean) : Object.keys(EXTENSIONS[known])[0];
  const stem = (takes(known, clean) ? clean.slice(0, -ending.length - 1) : clean).slice(0, MAX_NAME - 6) || 'from-studio';
  return { lang: known, name: `${stem}.${ending}`, content, reopen: reopen === true };
}

/**
 * Finds the tab for the file: one that already holds it, or a new one. Existing files keep their names and contents.
 * The index is -1 when the workspace has no room.
 */
export function addHandoff(files: Workspace, { lang, name, content, reopen }: Handoff): { files: Workspace; index: number } {
  const known = files[lang].findIndex((file) =>
    reopen
      ? file.name.toLowerCase() === name.toLowerCase()
      : file.content === content && (file.name === name || file.name.replace(/-\d+(?=\.\w+$)/, '') === name)
  );
  if (known >= 0 || isFull(files[lang])) return { files, index: known };
  const free = freeName(name, files[lang].map((file) => file.name));
  return { files: { ...files, [lang]: [...files[lang], makeFile(lang, free, content)] }, index: files[lang].length };
}
