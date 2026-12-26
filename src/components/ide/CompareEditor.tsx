import React, { useEffect, useRef, useState } from 'react';
import { DiffEditor, type DiffOnMount, type Monaco } from '@monaco-editor/react';

interface CompareEditorProps {
  original: string;
  modified: string;
  language: string;
  fontSize: number;
  wordWrap: boolean;
  beforeMount: (monaco: Monaco) => void;
}

/**
 * Open models of one language share a single TypeScript worker, so diff copies would give the user's
 * own file "Duplicate function implementation" markers. JavaScript and TypeScript have separate
 * workers and near-identical highlighting: showing the copies in the other one keeps them apart.
 */
const DIFF_LANGUAGE: Record<string, string> = {
  typescript: 'javascript',
  javascript: 'typescript',
};

/** Read-only diff of the starter against the user's code. */
export function CompareEditor({
  original,
  modified,
  language,
  fontSize,
  wordWrap,
  beforeMount,
}: CompareEditorProps) {
  const [changes, setChanges] = useState<number | null>(null);
  const disposeModels = useRef<() => void>(undefined);

  // @monaco-editor/react disposes the models before the widget, which makes Monaco throw
  // "TextModel got disposed before DiffEditorWidget model got reset". The keepCurrent*Model
  // props leave the models to us, and we release them once the widget itself is gone.
  useEffect(
    () => () => {
      const release = disposeModels.current;
      if (release) setTimeout(release, 0);
    },
    []
  );

  const handleMount: DiffOnMount = (editor) => {
    const models = editor.getModel();
    disposeModels.current = () => {
      models?.original.dispose();
      models?.modified.dispose();
    };
    const count = () => setChanges(editor.getLineChanges()?.length ?? null);
    editor.onDidUpdateDiff(count);
    count();
  };

  return (
    <div className="flex flex-col h-full bg-[#0b1020]" data-compare="starter">
      <div className="shrink-0 flex flex-wrap items-center gap-2 px-3 py-1.5 bg-slate-900 border-b border-white/10 text-[11px] font-mono">
        <span className="text-rose-300">− Starter</span>
        <span className="text-emerald-200">+ Your code</span>
        <span className="text-slate-300" role="status">
          {changes === null
            ? 'Comparing…'
            : changes === 0
            ? 'No changes from the starter'
            : `${changes} changed ${changes === 1 ? 'section' : 'sections'}`}
        </span>
        <span className="text-slate-400">Read-only</span>
      </div>
      <div className="flex-1 min-h-0">
        <DiffEditor
          height="100%"
          original={original}
          modified={modified}
          language={DIFF_LANGUAGE[language] ?? language}
          theme="keycraft-studio-dark"
          keepCurrentOriginalModel
          keepCurrentModifiedModel
          beforeMount={beforeMount}
          onMount={handleMount}
          options={{
            readOnly: true,
            originalEditable: false,
            automaticLayout: true,
            scrollBeyondLastLine: false,
            minimap: { enabled: false },
            // The two sides declare the same names, which a language worker reports as duplicates.
            renderValidationDecorations: 'off',
            // The revert menu is useless here, and it throws if the diff closes right after opening.
            renderGutterMenu: false,
            fontSize,
            fontFamily: 'var(--font-mono), JetBrains Mono, monospace',
            wordWrap: wordWrap ? 'on' : 'off',
            diffWordWrap: wordWrap ? 'on' : 'off',
          }}
        />
      </div>
    </div>
  );
}
