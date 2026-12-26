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

const LANGUAGES: CodingLanguage[] = ['web', 'python', 'go', 'cpp'];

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

/** Every file falls back on its own: current workspace, then old drafts, then the starter. */
export function loadWorkspace(starters: Workspace): Workspace {
  const current = readRecord(WORKSPACE_KEY);
  const legacy = readRecord(LEGACY_DRAFT_KEY);
  const restored = cloneWorkspace(starters);
  for (const lang of LANGUAGES) {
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
    const data: Record<string, { name: string; content: string }[]> = {};
    for (const lang of LANGUAGES) {
      data[lang] = files[lang].map(({ name, content }) => ({ name, content }));
    }
    window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
