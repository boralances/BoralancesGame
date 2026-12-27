'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import type { Group } from 'three';
import { downloadBlob } from '@/lib/download';
import { geometryChars, IMPORT_LIMITS } from './importedGeometry';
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
import type { BlenderMesh, BlenderSceneState } from './types';

type Notice = { kind: 'success' | 'error'; text: string } | null;

const SUCCESS_MS = 6000;
const MODEL_FILE_TYPES = '.glb,.gltf,model/gltf-binary,model/gltf+json';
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
  const asModel = useRef(false);
  /** Undo history keeps only ids; the geometry behind them lives here. */
  const models = useRef(new Map<string, ReferenceModel>());
  const latest = useRef(0);
  const [opening, setOpening] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const dismiss = useCallback(() => setNotice(null), []);
  /** A hint that goes away by itself. */
  const say = useCallback((text: string) => setNotice({ kind: 'success', text }), []);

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
    async (file: File, importing = false) => {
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
        const opened = readSceneFile(await file.arrayBuffer(), importing);
        if (turn !== latest.current) return;
        if (opened.kind === 'scene') {
          openScene(() => opened.scene);
          const count = opened.scene.meshes.length;
          setNotice({ kind: 'success', text: `Opened ${file.name}: ${count} editable ${count === 1 ? 'part' : 'parts'}. Undo brings your last scene back.` });
          return;
        }
        const [{ loadModel, toReference }, { bakeModel, importedPart }] = await Promise.all([
          import('./referenceModel'),
          import('./importModel'),
        ]);
        const loaded = await loadModel(opened.bytes);
        if (turn !== latest.current) {
          loaded.dispose();
          return;
        }
        let part: BlenderMesh | null = null;
        let textured = false;
        let model: ReferenceModel | null = null;
        const edge = partsEdge();
        try {
          const baked = bakeModel(loaded.root);
          if (baked) {
            const name = file.name.replace(/\.(glb|gltf)$/i, '').trim().slice(0, FILE_LIMITS.name) || 'Imported model';
            part = importedPart(baked, name, `imported-${Date.now()}`, edge);
            textured = baked.textured;
          } else {
            model = toReference(loaded);
          }
        } finally {
          // A reference keeps drawing the loaded model. An editable part has its own copy.
          if (!model) loaded.dispose();
        }
        if (part) {
          const added = part;
          const { meshes } = sceneRef.current;
          if (meshes.length >= FILE_LIMITS.parts) throw new SceneFileError(`A scene can hold ${FILE_LIMITS.parts} objects. Delete one first.`);
          if (geometryChars([...meshes, added].map((m) => m.geometry)) > IMPORT_LIMITS.sceneChars) {
            throw new SceneFileError('The imported models in this scene are too large together. Delete one first.');
          }
          openScene((prev) => ({
            ...prev,
            meshes: [...prev.meshes, added],
            selectedMeshId: added.id,
            selectedIds: [added.id],
            mode: 'object',
            shading: 'material',
            lastAction: 'import-model',
          }));
          const count = added.geometry!.triangles;
          setNotice({
            kind: 'success',
            text: `Imported ${file.name} as one part (${count.toLocaleString('en')} triangles). Move, rotate, scale and color it like any object.${textured ? ' Its image textures are not kept.' : ''}`,
          });
          return;
        }
        if (!model) return;
        const id = `ref-${turn}`;
        models.current.set(id, model);
        if (edge !== null) model.object.position.x += edge + 0.5 + model.width / 2;
        openScene((prev) => ({
          ...prev,
          reference: { id, name: file.name.slice(0, FILE_LIMITS.name), triangles: loaded.triangles },
          lastAction: 'open-reference',
        }));
        setNotice({
          kind: 'success',
          text: `${file.name} is too detailed to edit (the limit is ${IMPORT_LIMITS.triangles.toLocaleString('en')} triangles), so it is shown as a reference. It is not saved with your scene.`,
        });
      } catch (error) {
        if (turn === latest.current) setNotice({ kind: 'error', text: messageOf(error) });
      } finally {
        if (turn === latest.current) setOpening(false);
      }
    },
    [locked, openScene, partsEdge, sceneRef]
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
    say,
    pick: (importing = false) => {
      const input = inputRef.current;
      if (!input) return;
      asModel.current = importing;
      input.accept = importing ? MODEL_FILE_TYPES : SCENE_FILE_TYPES;
      input.click();
    },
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
          if (file) void open(file, asModel.current);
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
      {locked ? LOCKED_TEXT : 'Drop a .kcscene.json to open it, or a .glb or .gltf to import it'}
    </div>
  );
}
