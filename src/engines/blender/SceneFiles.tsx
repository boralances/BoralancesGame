'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import type { Group } from 'three';
import { downloadBlob } from '@/lib/download';
import type { ReferenceModel } from './referenceModel';
import {
  FILE_LIMITS,
  SCENE_FILE_NAME,
  SCENE_FILE_TYPES,
  SceneFileError,
  parseScene,
  readSceneFile,
  serializeScene,
} from './sceneFile';
import type { BlenderSceneState } from './types';

type Notice = { kind: 'success' | 'error'; text: string } | null;

const SUCCESS_MS = 6000;
const LOCKED_TEXT = 'Files open in the Blender sandbox. In an exercise you build the parts yourself.';

const messageOf = (error: unknown) =>
  error instanceof SceneFileError ? error.message : 'The file could not be opened.';

/** Opening, saving and drag-and-drop for the Blender sandbox, plus the memory of opened models. */
export function useSceneFiles({
  locked,
  sceneRef,
  openScene,
  partsEdge,
}: {
  locked: boolean;
  sceneRef: React.RefObject<BlenderSceneState>;
  openScene: (updater: (prev: BlenderSceneState) => BlenderSceneState) => void;
  /** Right edge of the editable parts, so a reference stands next to them. Null for an empty scene. */
  partsEdge: () => number | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  /** Undo history keeps only ids; the geometry behind them lives here. */
  const models = useRef(new Map<string, ReferenceModel>());
  const latest = useRef(0);
  const [opening, setOpening] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const dismiss = useCallback(() => setNotice(null), []);

  useEffect(() => {
    if (notice?.kind !== 'success') return;
    const timer = setTimeout(dismiss, SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [notice, dismiss]);

  useEffect(() => {
    const held = models.current;
    return () => {
      latest.current++;
      held.forEach((model) => model.dispose());
      held.clear();
    };
  }, []);

  const pruneModels = useCallback((scenes: BlenderSceneState[]) => {
    if (!models.current.size) return;
    const used = new Set(scenes.map((s) => s.reference?.id));
    models.current.forEach((model, id) => {
      if (used.has(id)) return;
      model.dispose();
      models.current.delete(id);
    });
  }, []);

  const open = useCallback(
    async (file: File) => {
      if (locked) {
        setNotice({ kind: 'error', text: LOCKED_TEXT });
        return;
      }
      const turn = ++latest.current;
      setOpening(true);
      setNotice(null);
      try {
        // Checked before reading, so a huge file never reaches memory.
        if (file.size > FILE_LIMITS.modelBytes) throw new SceneFileError('The file is larger than 20 MB.');
        const opened = readSceneFile(await file.arrayBuffer());
        if (turn !== latest.current) return;
        if (opened.kind === 'scene') {
          openScene(() => opened.scene);
          const count = opened.scene.meshes.length;
          setNotice({ kind: 'success', text: `Opened ${file.name}: ${count} editable ${count === 1 ? 'part' : 'parts'}. Undo brings your last scene back.` });
          return;
        }
        const { loadReferenceModel } = await import('./referenceModel');
        const model = await loadReferenceModel(opened.bytes);
        if (turn !== latest.current) {
          model.dispose();
          return;
        }
        const id = `ref-${turn}`;
        models.current.set(id, model);
        const edge = partsEdge();
        if (edge !== null) model.object.position.x += edge + 0.5 + model.width / 2;
        openScene((prev) => ({
          ...prev,
          reference: { id, name: file.name.slice(0, FILE_LIMITS.name), triangles: model.triangles },
          lastAction: 'open-reference',
        }));
        setNotice({
          kind: 'success',
          text: `${file.name} is shown as a reference, resized to fit the grid. You can look at it but not edit it, and it is not saved with your scene.`,
        });
      } catch (error) {
        if (turn === latest.current) setNotice({ kind: 'error', text: messageOf(error) });
      } finally {
        if (turn === latest.current) setOpening(false);
      }
    },
    [locked, openScene, partsEdge]
  );

  const save = useCallback(() => {
    const scene = sceneRef.current;
    const source = serializeScene(scene);
    try {
      // Never hand out a file that "Open…" would refuse.
      parseScene(source);
    } catch (error) {
      setNotice({ kind: 'error', text: `Not saved. ${messageOf(error)}` });
      return;
    }
    downloadBlob(new Blob([source], { type: 'application/json' }), SCENE_FILE_NAME);
    setNotice({
      kind: 'success',
      text: scene.reference ? 'Scene saved. The reference model is not part of the file.' : 'Scene saved.',
    });
  }, [sceneRef]);

  const dropHandlers = useMemo(() => {
    const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');
    return {
      // Without preventDefault the browser would leave the page and lose the scene.
      onDragOver: (e: React.DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = locked ? 'none' : 'copy';
        setDragging(true);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      },
      onDrop: (e: React.DragEvent) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setDragging(false);
        const [file, ...rest] = Array.from(e.dataTransfer.files);
        if (rest.length) setNotice({ kind: 'error', text: 'Drop one file at a time.' });
        else if (file) void open(file);
      },
    };
  }, [locked, open]);

  return {
    opening,
    dragging,
    notice,
    dismiss,
    save,
    pruneModels,
    dropHandlers,
    pick: () => inputRef.current?.click(),
    modelFor: (id: string): Group | null => models.current.get(id)?.object ?? null,
    input: (
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={SCENE_FILE_TYPES}
        aria-label="Open a scene or model file"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          // Choosing the same file twice must fire again.
          e.currentTarget.value = '';
          if (file) void open(file);
        }}
      />
    ),
  };
}

export function FileNotice({ notice, onDismiss }: { notice: Notice; onDismiss: () => void }) {
  if (!notice) return null;
  const isError = notice.kind === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`absolute bottom-24 left-1/2 z-20 flex w-max max-w-[min(28rem,94%)] -translate-x-1/2 items-start gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg ${
        isError ? 'border-rose-400/60 bg-rose-950 text-rose-100' : 'border-teal-400/50 bg-slate-950 text-teal-100'
      }`}
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{notice.text}</span>
      <button type="button" className="-m-1 rounded p-1 hover:bg-white/10" aria-label="Dismiss message" onClick={onDismiss}>
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}

export function DropHint({ locked }: { locked: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-2 z-30 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-300/70 bg-slate-950/85 p-6 text-center text-sm font-bold text-sky-100">
      <FolderOpen className="h-6 w-6" aria-hidden />
      {locked ? LOCKED_TEXT : 'Drop a .kcscene.json, .glb or .gltf file to open it'}
    </div>
  );
}
