import React, { useEffect, useRef, useState } from 'react';
import { DiffEditor, type DiffOnMount } from '@monaco-editor/react';
import { defineStudioTheme, STUDIO_EDITOR_OPTIONS, STUDIO_THEME } from './monacoTheme';

interface CompareEditorProps {
  original: string;
  modified: string;
  language: string;
  fontSize: number;
  wordWrap: boolean;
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
    <div className="flex h-full flex-col bg-well" data-compare="starter">
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-subtle bg-surface-1 px-3 py-1.5 text-[13px]">
        <span className="font-medium text-bad">− Starter</span>
        <span className="font-medium text-ok">+ Your code</span>
        <span className="text-ink-2 tabular-nums" role="status">
          {changes === null
            ? 'Comparing…'
            : changes === 0
            ? 'No changes from the starter'
            : `${changes} changed ${changes === 1 ? 'section' : 'sections'}`}
        </span>
        <span className="ml-auto text-ink-3">Read-only</span>
      </div>
      <div className="flex-1 min-h-0">
        <DiffEditor
          height="100%"
          original={original}
          modified={modified}
          language={DIFF_LANGUAGE[language] ?? language}
          theme={STUDIO_THEME}
          keepCurrentOriginalModel
          keepCurrentModifiedModel
          beforeMount={defineStudioTheme}
          onMount={handleMount}
          options={{
            ...STUDIO_EDITOR_OPTIONS,
            readOnly: true,
            originalEditable: false,
            minimap: { enabled: false },
            // The two sides declare the same names, which a language worker reports as duplicates.
            renderValidationDecorations: 'off',
            // The revert menu is useless here, and it throws if the diff closes right after opening.
            renderGutterMenu: false,
            fontSize,
            lineHeight: Math.round(fontSize * 1.6),
            renderOverviewRuler: false,
            wordWrap: wordWrap ? 'on' : 'off',
            diffWordWrap: wordWrap ? 'on' : 'off',
          }}
        />
      </div>
    </div>
  );
}
