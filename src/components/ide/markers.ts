import type { Monaco } from '@monaco-editor/react';
import type * as MonacoTypes from 'monaco-editor';
import type { Diagnostic } from '@/lib/diagnostics';

const OWNER = 'keycraft-compiler';

/** Underlines run errors. An empty list removes them. */
export function setRunMarkers(monaco: Monaco, model: MonacoTypes.editor.ITextModel, items: Diagnostic[]): void {
  monaco.editor.setModelMarkers(
    model,
    OWNER,
    items.map(({ line, column, endColumn, message, hint }) => ({
      severity: monaco.MarkerSeverity.Error,
      startLineNumber: line,
      startColumn: column,
      endLineNumber: line,
      endColumn: endColumn ?? column + 1,
      message: hint ? `${message}\n${hint}` : message,
      source: 'KeyCraft',
    }))
  );
}

export function jumpTo(editor: MonacoTypes.editor.ICodeEditor, { line, column }: Diagnostic): void {
  editor.setPosition({ lineNumber: line, column });
  editor.revealLineInCenter(line);
  editor.focus();
}
