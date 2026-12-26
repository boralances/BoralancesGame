import type { BlueprintFlowNode, BlueprintGraphState, BlueprintNodeData } from '@/engines/blueprints/types';
import type { BlenderSceneState } from '@/engines/blender/types';
import type { CodingEditorState } from '@/engines/coding/types';
import type { CodeRange } from '@/data/lessons/codeAssist';
import type { editor } from 'monaco-editor';
import type { Cue } from '@/data/lessons/coachSteps';
import { currentReader } from './liveFeed';

/** The learner's work on the current step, as last reported by its sandbox. */
export interface LiveWork {
  scene?: BlenderSceneState;
  graph?: BlueprintGraphState;
  code?: CodingEditorState;
}

/** What a sandbox starts from when it is not the lesson's own starter. */
export interface WorkSeed {
  scene?: BlenderSceneState;
  graph?: Pick<BlueprintGraphState, 'nodes' | 'edges'>;
  code?: string;
}

const guideElement = (target: string) => document.querySelector<HTMLElement>(`[data-guide="${CSS.escape(target)}"]`);

export function pressGuide(target: string) {
  requestAnimationFrame(() => guideElement(target)?.click());
}

/** Dragged positions and typed values are not always reported, so they are read back from the canvas. */
export function readCanvas(nodes: BlueprintFlowNode[]): BlueprintFlowNode[] {
  return nodes.map((n) => {
    const el = document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(n.id)}"]`);
    if (!el) return n;
    const at = el.style.transform.match(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/);
    const position = at ? { x: Number(at[1]), y: Number(at[2]) } : n.position;
    if (n.type !== 'blueprintNode') return { ...n, position };
    const data = n.data as BlueprintNodeData;
    const values = { ...data.values };
    for (const key of Object.keys(values)) {
      const field = guideElement(`field-${n.id}${key}`);
      if (field instanceof HTMLInputElement) values[key] = field.type === 'checkbox' ? field.checked : field.type === 'number' ? Number(field.value) : field.value;
    }
    return { ...n, position, data: { ...data, values } };
  });
}

/** Edits the open editor in place, which keeps its undo history. Returns false when no editor is ready. */
export async function editCode(current: string, change: { code?: string; line?: number; selections?: CodeRange[] }): Promise<boolean> {
  const host = guideElement('editor');
  if (!host?.querySelector('.monaco-editor')) return false;
  const { loader } = await import('@monaco-editor/react');
  const monaco = await loader.init();
  const plain = (s: string) => s.replace(/\r/g, '');
  const target = monaco.editor
    .getEditors()
    .find((e: editor.ICodeEditor) => host.contains(e.getContainerDomNode()) && !e.getOption(monaco.editor.EditorOption.readOnly) && plain(e.getValue()) === plain(current));
  const model = target?.getModel();
  if (!target || !model) return false;
  if (change.code !== undefined) {
    target.pushUndoStop();
    target.executeEdits('lesson-help', [{ range: model.getFullModelRange(), text: change.code }]);
    target.pushUndoStop();
  }
  if (change.selections?.length)
    target.setSelections(
      change.selections.map((s) => ({
        selectionStartLineNumber: s.startLine, selectionStartColumn: s.startColumn, positionLineNumber: s.endLine, positionColumn: s.endColumn,
      }))
    );
  else if (change.line) {
    const lineNumber = Math.min(change.line, model.getLineCount());
    target.setPosition({ lineNumber, column: model.getLineMaxColumn(lineNumber) });
    target.revealLineInCenterIfOutsideViewport(lineNumber);
  }
  return true;
}

const MOVES: Record<string, string> = {
  start: 'Started the playtest.', ArrowRight: 'Stepped forward.', Space: 'Leaped two tiles.', KeyE: 'Picked up the crystal.',
  KeyQ: 'Switched lane.', KeyD: 'Dashed three tiles.', back: 'Took back the last move.', finish: 'Finished the project.',
};

/** Plays one move of an open platform level, or sets one tile. Returns undefined when no level is open. */
export async function playLevelMove(cues: Cue[]): Promise<string | undefined> {
  const target = currentReader('course')?.(undefined, cues)?.target;
  if (!target) return undefined;
  // A tile button cycles through its types, so it may need a few presses to reach the right one.
  for (let i = 0; i < 6; i++) {
    guideElement(target)?.click();
    await new Promise((done) => setTimeout(done, 60));
    if (!target.startsWith('tile-') || currentReader('course')?.(undefined, cues)?.target !== target) break;
  }
  return target.startsWith('tile-') ? `Set tile ${Number(target.slice(5)) + 1} to the right type.` : MOVES[target] ?? 'Played the next move.';
}
