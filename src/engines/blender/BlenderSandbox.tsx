'use client';
import {useReport} from "@/components/lesson/liveFeed";
import {modelAdvice} from "@/data/lessons/liveCoach";

import {modelChecks} from '@/data/lessons/workshops';
import {alignPartToGuide,guidePartFor} from '@/data/lessons/assist';
import {downloadBlob} from '@/lib/download';
import {useReducedMotion} from '@/hooks/useReducedMotion';
import {grouped,selection,selectMesh,finishes} from './groups';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box, Camera, CheckCircle2, Circle, Download, Eye, EyeOff, Film, Focus, FolderOpen, Grid2x2Check, Grid3x3, Import, Keyboard, Magnet, Maximize,
  MousePointer2, Move3D, PanelRight, Redo2, Rotate3D, RotateCcw, Save, Scaling, ScanEye, SquareDashed, Sun, Trash2, Undo2, X, type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { getTrackMeta } from '@/data/lessons';
import { Box3 } from 'three';
import { BlenderViewport, type HandleTool, type LightingPreset, type ViewRequest } from './BlenderViewport';
import {
  createDefaultBlenderScene,
  type AxisLock,
  type BlenderMesh,
  type BlenderSceneState,
  type CameraPreset,
  type FaceNormalTuple,
  type MeshPrimitiveType,
  type ModalTransformState,
  type ShadingMode,
} from './types';
import { axesOf, GUIDE_SCALE_RANGE, snapPosition, snapScale, type GuideSnap } from './guideSnap';
import { GLTF_SCENE_KEY, readScene, sceneToFile } from './sceneFile';
import { DropHint, FileNotice, useSceneFiles } from './SceneFiles';
import { SnapshotModal } from './SnapshotModal';
import { ShortcutSheet } from './ShortcutSheet';
import { TimelineBar, type TimelineHandle } from './TimelineBar';
import { carryPath, clampFrame, deleteKeyframe, frameOf, hasUnkeyedChange, insertKeyframe, isAnimated, neighbourKey, sceneAtFrame } from './animation';
import type { CaptureFn } from './snapshot';
import { useWorkspaceAccess } from '@/lib/creations';
import { useGameStore } from '@/store/useGameStore';
import {
  playCameraShutter,
  playFaceSlide,
  playGizmoGrab,
  playGridSnap,
  playMenuOpen,
  playPieWhoosh,
  playToggleLatch,
  playWireSnap,
} from '@/lib/audio';
import { kitMeshes, STARTER_KITS } from './starterKits';
import { blurOnClick } from '@/hooks/useShortcutGuard';

interface BlenderSandboxProps {
  initialScene?: BlenderSceneState;
  resetSignal?: number;
  onStateChange?: (state: BlenderSceneState) => void;
}

const PRIMITIVE_MENU: Array<{ type: MeshPrimitiveType; label: string; color: string }> = [
  { type: 'cube', label: 'Cube', color: '#94a3b8' },
  { type: 'sphere', label: 'UV Sphere', color: '#38bdf8' },
  { type: 'cylinder', label: 'Cylinder', color: '#fb923c' },
  { type: 'torus', label: 'Torus', color: '#a78bfa' },
  { type: 'cone', label: 'Cone', color: '#34d399' },
  { type: 'plane', label: 'Plane', color: '#cbd5e1' },
  { type: 'icosphere', label: 'Icosphere', color: '#f472b6' },
  { type: 'capsule', label: 'Capsule', color: '#facc15' },
];

/** Shortcuts that change objects. They pause playback first, so they act on the pose that is shown. */
const EDIT_KEYS = new Set(['g', 'r', 's', 'e', 'i', 'x', 'delete', 'd', 'a', 'h', 'tab']);

/** A dialog of the page around the sandbox, such as Saved creations, keeps the keyboard to itself. */
const dialogOpen = () => document.querySelector('[aria-modal="true"]') !== null;

const IMPORTED_HINT = 'An imported model keeps its faces. Move, Rotate, Scale, materials, Mirror and Array work on it.';

const ACCENT = getTrackMeta('blender').accentHex;

const VIEWS: Array<{ id: CameraPreset; label: string; title: string }> = [
  { id: 'perspective', label: 'Persp', title: 'Perspective view' },
  { id: 'front', label: 'Front', title: 'Front view (1)' },
  { id: 'right', label: 'Right', title: 'Right view (3)' },
  { id: 'top', label: 'Top', title: 'Top view (7)' },
];

function GuideCue({ label }: { label: string }) {
  return <Badge role="status" tone="ok" icon={<Magnet aria-hidden />}>On guide · {label}</Badge>;
}

function FileButton({ label, text, hint, Icon, disabled, onClick }: {
  /** The full name, for the tooltip and screen readers. */
  label: string;
  text: string;
  hint?: string;
  Icon: LucideIcon;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ?? label}
      disabled={disabled}
      onClick={onClick}
      className="flex min-w-0 flex-col items-center gap-1 rounded-control py-1.5 text-xs font-medium text-ink-2 transition-colors enabled:hover:bg-surface-2 enabled:hover:text-ink disabled:opacity-45"
    >
      <Icon className="size-[17px]" aria-hidden />
      {text}
    </button>
  );
}

export default function BlenderSandbox({
  initialScene,
  resetSignal = 0,
  onStateChange,
}: BlenderSandboxProps) {
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const osMode = useGameStore((s) => s.osMode);
  const [scene, setScene] = useState<BlenderSceneState>(
    () => initialScene ?? createDefaultBlenderScene()
  );
  const [modalTransform, setModalTransform] = useState<ModalTransformState | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [deleteMenuOpen, setDeleteMenuOpen] = useState(false);
  const [shadingPieOpen, setShadingPieOpen] = useState(false);
  const [hoveredShading, setHoveredShading] = useState<ShadingMode | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const sceneRef = useRef(scene);
  const modalRef = useRef(modalTransform);
  const isDuplicateGrabRef = useRef(false);
  /** The focused control was clicked, so Tab and Space still belong to the viewport. */
  const pointerFocusRef = useRef(false);

  sceneRef.current = scene;
  modalRef.current = modalTransform;

  const modelRef = useRef<import('three').Group>(null);
  const captureRef = useRef<CaptureFn | null>(null);
  const [snapshot, setSnapshot] = useState<{ image: HTMLCanvasElement | null } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Lessons, jobs and capstones listen to the scene; there, a file could replace the exercise.
  const isExercise = Boolean(initialScene || onStateChange);
  // Exercises judge single key presses, so the timeline and its keys belong to the free sandbox only.
  const canAnimate = !isExercise;
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const clockRef = useRef(1);
  const timelineRef = useRef<TimelineHandle>(null);
  const showFrame = useCallback((frame: number) => timelineRef.current?.show(frame), []);
  /** Playback only moves the drawn objects. Here the scene catches up with the frame it stopped on. */
  const pause = useCallback(() => {
    if (!playingRef.current) return;
    playingRef.current = false;
    setPlaying(false);
    const next = sceneAtFrame(sceneRef.current, Math.floor(clockRef.current));
    sceneRef.current = next;
    setScene(next);
  }, []);
  /** Like selecting, moving the playhead is not an undo step. */
  const goToFrame = useCallback((frame: number) => {
    if (modalRef.current) return;
    pause();
    const at = clampFrame(frame);
    if (at === frameOf(sceneRef.current)) return;
    const next = sceneAtFrame(sceneRef.current, at);
    sceneRef.current = next;
    setScene(next);
  }, [pause]);
  const stepFrame = useCallback((direction: 1 | -1) => {
    pause();
    goToFrame(frameOf(sceneRef.current) + direction);
  }, [pause, goToFrame]);
  const jumpToKey = useCallback((direction: 1 | -1) => {
    pause();
    const { meshes } = sceneRef.current;
    const picked = meshes.filter((m) => selection(sceneRef.current).includes(m.id) && isAnimated(m));
    const frame = neighbourKey(picked.length ? picked : meshes, frameOf(sceneRef.current), direction);
    if (frame !== null) goToFrame(frame);
  }, [pause, goToFrame]);
  const openRender = useCallback(() => {
    setAddMenuOpen(false);
    setDeleteMenuOpen(false);
    setShadingPieOpen(false);
    playCameraShutter(useGameStore.getState().soundEnabled);
    setSnapshot({ image: captureRef.current?.() ?? null });
    pause();
  }, [pause]);
  const [exportStatus,setExportStatus] = useState('Export GLB');
  const exportModel = async () => {
    if (!modelRef.current) return;
    setExportStatus('Exporting...');
    try {
      if (playingRef.current) {
        pause();
        // The drawn objects reach the paused pose with the next frames.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }
      const scene = sceneRef.current;
      const {GLTFExporter} = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const model = modelRef.current.clone();
      // Lets "Open…" bring the parts back editable instead of as a fixed mesh.
      model.userData = {[GLTF_SCENE_KEY]:sceneToFile(scene)};
      model.children.slice().forEach(group=>{
        const object=scene.meshes.find(m=>m.id===group.userData.owner);
        if(!object||object.hidden){model.remove(group);return}
        function clean(parent:import('three').Object3D){
          for(const child of parent.children.slice()){
            if(child.type==='Group'){clean(child);continue}
            const mesh=child as import('three').Mesh;
            if(!mesh.isMesh||mesh.geometry.type==='PlaneGeometry'){parent.remove(child);continue}
            mesh.clear();
            const mat=(mesh.material as import('three').MeshStandardMaterial).clone();
            // The file gets the finish, not the viewport's shading or X-Ray.
            const glass=object!.finish==='Glass';
            mat.color.set(object!.color);mat.wireframe=false;mat.roughness=object!.roughness??0.22;mat.metalness=object!.metalness??0.3;
            mat.transparent=glass;mat.opacity=glass?0.4:1;mat.depthWrite=!glass;
            mesh.material=mat;
          }
        }
        clean(group);
      });
      const glb = await new GLTFExporter().parseAsync(model,{binary:true});
      downloadBlob(new Blob([glb as ArrayBuffer],{type:'model/gltf-binary'}),'KeyCraft-model.glb');
      setExportStatus('Export GLB');
    } catch {
      setExportStatus('Retry export');
    }
  };
  const [guides,setGuides]=useState(true);
  const activeObject = scene.meshes.find(m => selection(scene).includes(m.id));
  const [tool,setTool]=useState<HandleTool|null>(null);
  const [request,setRequest]=useState<ViewRequest>({action:'preset'});
  const [query,setQuery]=useState('');
  const [snapEnabled,setSnapEnabled]=useState(false);
  const [guideSnap,setGuideSnap]=useState(true);
  const [guideCue,setGuideCue]=useState<GuideSnap['cue']>(null);
  const showCue=useCallback((next:GuideSnap['cue'])=>
    setGuideCue(prev=>prev?.guideId===next?.guideId&&prev?.label===next?.label?prev:next),[]);
  const reducedMotion=useReducedMotion();
  // Pulling toward an outline the player has hidden would feel like a fault.
  const hasGuide=!!scene.guide?.length;
  const guideActive=hasGuide&&guides&&guideSnap;
  const snapTarget=useCallback((mesh:BlenderMesh)=>guidePartFor(sceneRef.current,mesh),[]);
  const history=useRef({past:[] as BlenderSceneState[],future:[] as BlenderSceneState[]});
  const beforeTransform=useRef<BlenderSceneState|null>(null);
  const beginTransform=useCallback((transform:ModalTransformState)=>{
    pause();
    beforeTransform.current=sceneRef.current;
    setModalTransform(transform);
  },[pause]);

  const restore=useCallback((redo:boolean)=>{
    if(modalRef.current) return;
    const {past,future}=history.current;
    const previous=(redo?future:past).pop();
    if(!previous) return;
    pause();
    (redo?past:future).push(sceneRef.current);
    const next={...previous,lastAction:redo?'redo':'undo'};
    sceneRef.current=next;
    setScene(next);
    if(onStateChange) queueMicrotask(()=>onStateChange(next));
    setAddMenuOpen(false);
    setShadingPieOpen(false);
    setDeleteMenuOpen(false);
  },[onStateChange,pause]);
  const [inspector,setInspector] = useState(true);
  useReport('blender',c=>{
    const advice=modelAdvice(scene,inspector,addMenuOpen,activeObject?.id,c);
    if(!advice)return;
    const xyz=(v:number[])=>[v[0],v[2],v[1]].map(x=>+x.toFixed(2)).join(', ');
    const selection=activeObject?activeObject.name+' / Move '+xyz(activeObject.position)+' / Scale '+xyz(activeObject.scale)+(activeObject.finish?' / '+activeObject.finish:''):'Nothing selected';
    return {...advice,observation:scene.meshes.length?scene.meshes.length+' in scene / '+selection:'Empty scene'};
  },[scene,inspector,addMenuOpen]);
  const [showGrid, setShowGrid] = useState(true);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('studio');

  useEffect(()=>{
    const container=containerRef.current;
    if(!container) return;
    let narrow=false;
    const observer=new ResizeObserver(([entry])=>{
      const compact=entry.contentRect.width<=780;
      if(compact!==narrow) setInspector(!compact);
      narrow=compact;
    });
    observer.observe(container);
    return ()=>observer.disconnect();
  },[]);

  // Reset when lesson step changes
  useEffect(() => {
    const next = initialScene ?? createDefaultBlenderScene();
    setTool(null);
    setRequest({action:'preset'});
    setQuery('');
    history.current={past:[],future:[]};
    beforeTransform.current=null;
    playingRef.current=false;
    setPlaying(false);
    setScene(next);
    setModalTransform(null);
    setAddMenuOpen(false);
    setDeleteMenuOpen(false);
    setShadingPieOpen(false);
    setGuideCue(null);
    isDuplicateGrabRef.current = false;
  }, [initialScene, resetSignal]);

  const commitScene = useCallback(
    // `exact`: the updater already placed every object, so a selected group must not follow its primary.
    (updater: (prev: BlenderSceneState) => BlenderSceneState, exact = false) => {
      let updated=updater(sceneRef.current);
      // Changing objects during playback applies to the pose on screen. View changes let it run on.
      if(playingRef.current&&updated.meshes!==sceneRef.current.meshes){
        pause();
        updated=updater(sceneRef.current);
      }
      const previous=beforeTransform.current ?? sceneRef.current;
      const next=exact?updated:grouped(sceneRef.current,updated);
      beforeTransform.current=null;
      if(next===sceneRef.current) return;
      history.current.past.push(previous);
      if(history.current.past.length>50) history.current.past.shift();
      history.current.future=[];
      sceneRef.current=next;
      setScene(next);
      if(onStateChange) queueMicrotask(()=>onStateChange(next));
    },
    [onStateChange, pause]
  );

  const confirmModalTransform = useCallback(() => {
    const active = modalRef.current;
    if (!active) return;

    if (active.kind === 'extrude' || active.kind === 'inset') playFaceSlide(soundEnabled);
    else playGridSnap(soundEnabled);
    setGuideCue(null);

    if (active.kind === 'extrude') {
      const depth = Math.max(0.15, active.extrudeDepth ?? 0.5);
      const normal = sceneRef.current.selectedFaceNormal;
      setModalTransform(null);
      commitScene((prev) => ({
        ...prev,
        meshes: prev.meshes.map((m) =>
          m.id === prev.selectedMeshId
            ? {
                ...m,
                extrusions: [
                  ...m.extrusions,
                  { id: `ext-${Date.now()}`, normal, depth },
                ],
              }
            : m
        ),
        lastAction: 'extrude',
      }));
      return;
    }

    if (active.kind === 'inset') {
      const amount = Math.max(0.08, Math.min(0.75, active.insetAmount ?? 0.25));
      const normal = sceneRef.current.selectedFaceNormal;
      setModalTransform(null);
      commitScene((prev) => ({
        ...prev,
        meshes: prev.meshes.map((m) =>
          m.id === prev.selectedMeshId
            ? {
                ...m,
                insets: [
                  ...(m.insets ?? []),
                  { id: `ins-${Date.now()}`, normal, amount },
                ],
              }
            : m
        ),
        lastAction: 'inset',
      }));
      return;
    }

    const wasDuplicate = isDuplicateGrabRef.current;
    isDuplicateGrabRef.current = false;
    const actionTag = wasDuplicate
      ? 'duplicate'
      : `transform-${active.kind}${active.axisLock ? `-${active.axisLock}` : ''}`;

    setModalTransform(null);
    commitScene((prev) => ({
      ...prev,
      ...(wasDuplicate
        ? { meshes: prev.meshes.map((m) => (selection(prev).includes(m.id) ? carryPath(m, frameOf(prev)) : m)) }
        : {}),
      lastAction: actionTag,
    }));
  }, [commitScene, soundEnabled]);

  const cancelModalTransform = useCallback(() => {
    const active = modalRef.current;
    if (!active) return;
    isDuplicateGrabRef.current = false;
    setModalTransform(null);
    setGuideCue(null);
    if(beforeTransform.current){
      sceneRef.current=beforeTransform.current;
      setScene(beforeTransform.current);
    }
    beforeTransform.current=null;
  }, []);

  const openScene=useCallback((updater:(prev:BlenderSceneState)=>BlenderSceneState)=>{
    cancelModalTransform();
    setTool(null);
    setQuery('');
    setAddMenuOpen(false);
    setDeleteMenuOpen(false);
    setShadingPieOpen(false);
    commitScene(updater,true);
    if(sceneRef.current.meshes.some(isAnimated)) setTimelineOpen(true);
    setRequest({action:'all'});
  },[cancelModalTransform,commitScene]);
  const partsEdge=useCallback(()=>{
    const bounds=new Box3();
    modelRef.current?.children.forEach(child=>{if(child.userData.owner) bounds.expandByObject(child)});
    return bounds.isEmpty()?null:bounds.max.x;
  },[]);
  const files=useSceneFiles({locked:isExercise,sceneRef,openScene,partsEdge});
  const {pruneModels,say,dismiss}=files;
  useWorkspaceAccess('blender',isExercise?null:{
    read:()=>{ pause(); return sceneToFile(sceneRef.current); },
    open:data=>{ const saved=readScene(data); openScene(()=>saved); },
  });
  const playPause=useCallback(()=>{
    if(modalRef.current) return;
    if(playingRef.current){ pause(); return; }
    setTimelineOpen(true);
    if(!sceneRef.current.meshes.some(isAnimated)){
      say('Nothing to play yet. Select an object and press I to add a keyframe.');
      return;
    }
    clockRef.current=frameOf(sceneRef.current);
    playingRef.current=true;
    setPlaying(true);
  },[pause,say]);
  const addKeyframe=useCallback(()=>{
    if(modalRef.current) return;
    setTimelineOpen(true);
    pause();
    if(!sceneRef.current.selectedMeshId){
      say('Select an object first, then press I.');
      return;
    }
    playGridSnap(soundEnabled);
    dismiss();
    commitScene(insertKeyframe,true);
  },[commitScene,dismiss,pause,say,soundEnabled]);
  const removeKeyframe=useCallback(()=>{
    if(modalRef.current) return;
    pause();
    const before=sceneRef.current;
    commitScene(deleteKeyframe,true);
    if(sceneRef.current!==before) playWireSnap(soundEnabled);
  },[commitScene,pause,soundEnabled]);
  /** Face editing has nothing to work on in an imported model, so selecting one leaves Edit Mode. */
  const pickObject=useCallback((id:string,shift:boolean)=>setScene(prev=>{
    const next=selectMesh(prev,id,shift);
    const primary=next.meshes.find(m=>m.id===next.selectedMeshId);
    return primary?.type==='imported'?{...next,mode:'object'}:next;
  }),[]);
  useEffect(()=>{
    const {past,future}=history.current;
    pruneModels([scene,...past,...future]);
  },[scene,pruneModels]);

  const addPrimitive = useCallback(
    (item: (typeof PRIMITIVE_MENU)[number]) => {
      playWireSnap(soundEnabled);
      setAddMenuOpen(false);
      setQuery('');
      commitScene((prev) => {
        const offset = prev.meshes.length === 0 ? 0 : (prev.meshes.length % 4) * 1.4 - 1.4;
        const newMesh: BlenderMesh = {
          id: `${item.type}-${Date.now()}`,
          name: `${item.label}.${String(prev.meshes.length + 1).padStart(3, '0')}`,
          type: item.type,
          position: [offset, 0.55, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          color: item.color,
          extrusions: [],
        };
        return {
          ...prev,
          meshes: [...prev.meshes, newMesh],
          selectedMeshId: newMesh.id,
          mode: 'object',
          lastAction: `add-${item.type}`,
        };
      });
    },
    [commitScene, soundEnabled]
  );

  const confirmDelete = useCallback(() => {
    playWireSnap(soundEnabled);
    setDeleteMenuOpen(false);
    commitScene((prev) => {
      if (!prev.selectedMeshId) return prev;
      const remaining = prev.meshes.filter((m) => !selection(prev).includes(m.id));
      return {
        ...prev,
        meshes: remaining,
        selectedIds:[],selectedMeshId: remaining[remaining.length - 1]?.id ?? null,
        mode: 'object',
        lastAction: 'delete',
      };
    });
  }, [commitScene, soundEnabled]);

  const toggleMode = useCallback(() => {
        const primary = sceneRef.current.meshes.find((m) => m.id === sceneRef.current.selectedMeshId);
        if (!primary) return;
        if (primary.type === 'imported') {
          say(`Edit Mode is not available for ${primary.name}. ${IMPORTED_HINT}`);
          return;
        }
        playToggleLatch(soundEnabled);
        commitScene((prev) => {
          const nextMode = prev.mode === 'object' ? 'edit' : 'object';
          return {
            ...prev,
            mode: nextMode,
            selectedFaceNormal: [0, 1, 0],
            lastAction: `mode-${nextMode}`,
          };
        });

  }, [commitScene, say, soundEnabled]);

  const applyShading = useCallback(
    (mode: ShadingMode) => {
      playWireSnap(soundEnabled);
      setShadingPieOpen(false);
      setHoveredShading(null);
      commitScene((prev) => ({
        ...prev,
        shading: mode,
        lastAction: `shading-${mode}`,
      }));
    },
    [commitScene, soundEnabled]
  );

  const setCameraView = useCallback(
    (preset: CameraPreset) => {
      playMenuOpen(soundEnabled);
      setRequest({action:'preset'});
      commitScene((prev) => ({
        ...prev,
        cameraPreset: preset,
        lastAction: `view-${preset}`,
      }));
    },
    [commitScene, soundEnabled]
  );

  // Pointer move updates active modal transform live
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
      if(e.target instanceof Element && e.target.closest('.model-tools,.model-header,.model-properties')) return;
      const active = modalRef.current;
      if (!active || active.numericInput) return;

      const quantize=(n:number,step:number)=>snapEnabled||e.ctrlKey ? Math.round(n/step)*step : n;
      const dx = (e.clientX - active.startPointer.x) / 90;
      const dy = -(e.clientY - active.startPointer.y) / 90;

      if (active.kind === 'inset') {
        const amount = Math.max(0.08, Math.min(0.75, quantize(0.25 + (dx - dy) * 0.45, 0.05)));
        setModalTransform((prev) =>
          prev
            ? { ...prev, insetAmount: amount, deltaLabel: `Inset ${(amount * 100).toFixed(0)}%` }
            : null
        );
        return;
      }

      if (active.kind === 'extrude') {
        const depth = Math.max(0.15, Math.min(2.6, quantize(0.4 + dy * 1.1 + dx * 0.4,0.25)));
        setModalTransform((prev) =>
          prev
            ? { ...prev, extrudeDepth: depth, deltaLabel: `Extrude +${depth.toFixed(2)}m` }
            : null
        );
        return;
      }

      const snap = active.snapshot;
      let nextMesh = { ...snap };
      let label = '';

      if (active.kind === 'grab') {
        const pos: [number, number, number] = [...snap.position];
        if (active.axisLock === 'x') {
          pos[0] = snap.position[0] + dx * 1.4;
          label = `Grab [X] ${dx >= 0 ? '+' : ''}${(dx * 1.4).toFixed(2)}m`;
        } else if (active.axisLock === 'y') {
          pos[2] = snap.position[2] - dy * 1.4;
          label = `Grab [Y] ${dy >= 0 ? '+' : ''}${(dy * 1.4).toFixed(2)}m`;
        } else if (active.axisLock === 'z') {
          pos[1] = Math.max(0.1, snap.position[1] + dy * 1.4);
          label = `Grab [Z] ${dy >= 0 ? '+' : ''}${(dy * 1.4).toFixed(2)}m`;
        } else {
          pos[0] = snap.position[0] + dx * 1.2;
          pos[1] = Math.max(0.1, snap.position[1] + dy * 1.2);
          label = `Grab ΔX:${(dx * 1.2).toFixed(1)} ΔZ:${(dy * 1.2).toFixed(1)}`;
        }
        if(snapEnabled||e.ctrlKey){
          for(const axis of [0,1,2]) pos[axis]=snap.position[axis]+quantize(pos[axis]-snap.position[axis],0.25);
          label='XYZ · '+[pos[0],pos[2],pos[1]].map(n=>n.toFixed(2)).join(' / ');
        }
        const target=guideActive?snapTarget({...snap,position:pos}):undefined;
        if(target){
          // With grid steps on, reach half a step so the guide is never between two stops.
          const pulled=snapPosition(pos,target,axesOf(active.axisLock,[0,1]),snapEnabled||e.ctrlKey?0.125:undefined);
          pulled.value.forEach((v,i)=>{pos[i]=v});
          showCue(pulled.cue);
        }else showCue(null);
        nextMesh = { ...snap, position: pos };
      } else if (active.kind === 'scale') {
        const factor = Math.max(0.2, Math.min(3.5, quantize(1 + (dx + dy) * 0.75,0.1)));
        const sc: [number, number, number] = [...snap.scale];
        if (active.axisLock === 'x') {
          sc[0] = snap.scale[0] * factor;
          label = `Scale [X] ${factor.toFixed(2)}x`;
        } else if (active.axisLock === 'y') {
          sc[2] = snap.scale[2] * factor;
          label = `Scale [Y] ${factor.toFixed(2)}x`;
        } else if (active.axisLock === 'z') {
          sc[1] = snap.scale[1] * factor;
          label = `Scale [Z] ${factor.toFixed(2)}x`;
        } else {
          sc[0] = snap.scale[0] * factor;
          sc[1] = snap.scale[1] * factor;
          sc[2] = snap.scale[2] * factor;
          label = `Scale ${factor.toFixed(2)}x`;
        }
        const target=guideActive?snapTarget(snap):undefined;
        if(target){
          const step=snapEnabled||e.ctrlKey?0.05*Math.max(...snap.scale):0;
          const pulled=snapScale(sc,target,axesOf(active.axisLock,[0,1,2]),!active.axisLock,Math.max(GUIDE_SCALE_RANGE,step));
          pulled.value.forEach((v,i)=>{sc[i]=v});
          showCue(pulled.cue);
        }else showCue(null);
        nextMesh = { ...snap, scale: sc };
      } else if (active.kind === 'rotate') {
        const rad = quantize((dx + dy) * 1.8, Math.PI/12);
        const rot: [number, number, number] = [...snap.rotation];
        if (active.axisLock === 'x') {
          rot[0] = snap.rotation[0] + rad;
          label = `Rotate [X] ${Math.round((rad * 180) / Math.PI)}°`;
        } else if (active.axisLock === 'y') {
          rot[2] = snap.rotation[2] + rad;
          label = `Rotate [Y] ${Math.round((rad * 180) / Math.PI)}°`;
        } else if (active.axisLock === 'z') {
          rot[1] = snap.rotation[1] + rad;
          label = `Rotate [Z] ${Math.round((rad * 180) / Math.PI)}°`;
        } else {
          rot[1] = snap.rotation[1] + rad;
          label = `Rotate ${Math.round((rad * 180) / Math.PI)}°`;
        }
        nextMesh = { ...snap, rotation: rot };
      }

      setModalTransform((prev) => (prev ? { ...prev, deltaLabel: label } : null));
      setScene(prev=>grouped(prev,{...prev,meshes:prev.meshes.map(m=>m.id===snap.id?nextMesh:m)}));
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!modalRef.current) return;
      if(!(e.target instanceof Element) || !e.target.closest('.model-canvas')) return;
      if (e.button === 0) {
        confirmModalTransform();
      } else if (e.button === 2) {
        e.preventDefault();
        cancelModalTransform();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [confirmModalTransform, cancelModalTransform, snapEnabled, guideActive, snapTarget, showCue]);

  // Blender Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (snapshot || (canAnimate && dialogOpen())) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        if (e.key === 'Tab') pointerFocusRef.current = false;
        return;
      }

      // macOS types a symbol for Option + letter, so read the physical key there
      const key =
        e.altKey && !e.ctrlKey && /^Key[A-Z]$/.test(e.code) && !/^[a-z]$/i.test(e.key)
          ? e.code.slice(3).toLowerCase()
          : e.key.toLowerCase();
      const activeModal = modalRef.current;
      if (canAnimate && !activeModal && !e.ctrlKey && !e.metaKey && EDIT_KEYS.has(key)) pause();
      const curScene = sceneRef.current;

      if((e.ctrlKey || e.metaKey) && (key==='z'||key==='y')) {
        e.preventDefault();
        if(!e.repeat) restore(key==='y'||e.shiftKey);
        return;
      }

      const isEditable = target?.isContentEditable || target?.tagName === 'SELECT';
      if (canAnimate && e.key === 'F12' && e.shiftKey && !isEditable) {
        e.preventDefault();
        if (!activeModal && !e.repeat) setTimelineOpen((open) => !open);
        return;
      }
      if (e.key === 'F12' && !isEditable) {
        e.preventDefault();
        if (!activeModal && !e.repeat) openRender();
        return;
      }

      // Active modal transform controls
      if (activeModal) {
        if (key === 'enter') {
          e.preventDefault();
          confirmModalTransform();
          return;
        }
        if (key === 'escape') {
          e.preventDefault();
          cancelModalTransform();
          return;
        }
        if (activeModal.kind !== 'extrude' && activeModal.kind !== 'inset' && (key === 'x' || key === 'y' || key === 'z')) {
          e.preventDefault();
          const nextAxis: AxisLock = activeModal.axisLock === key ? null : (key as AxisLock);
          setModalTransform((prev) =>
            prev
              ? {
                  ...prev,
                  axisLock: nextAxis,
                  deltaLabel: `${prev.kind.toUpperCase()} ${nextAxis ? `[${nextAxis.toUpperCase()}-Axis]` : '[Free]'}`,
                }
              : null
          );
          return;
        }
        // Exact numeric entry during modal transform (e.g. G Z 1.5 Enter)
        if (/^[0-9.\-]$/.test(e.key) || e.key === 'Backspace') {
          e.preventDefault();
          setGuideCue(null);
          const curNum = activeModal.numericInput ?? '';
          const nextNum = e.key === 'Backspace' ? curNum.slice(0, -1) : curNum + e.key;
          const val = Number.parseFloat(nextNum);
          if (Number.isFinite(val)) {
            const snap = activeModal.snapshot;
            if (activeModal.kind === 'extrude') {
              const depth = Math.max(0.05, Math.min(4, Math.abs(val)));
              setModalTransform((prev) =>
                prev ? { ...prev, numericInput: nextNum, extrudeDepth: depth, deltaLabel: `Extrude =${nextNum}m` } : null
              );
              return;
            }
            if (activeModal.kind === 'inset') {
              const amount = Math.max(0.05, Math.min(0.75, Math.abs(val)));
              setModalTransform((prev) =>
                prev ? { ...prev, numericInput: nextNum, insetAmount: amount, deltaLabel: `Inset =${nextNum}` } : null
              );
              return;
            }
            let nextMesh = { ...snap };
            if (activeModal.kind === 'grab') {
              const pos: [number, number, number] = [...snap.position];
              const idx = activeModal.axisLock === 'y' ? 2 : activeModal.axisLock === 'z' ? 1 : 0;
              pos[idx] = snap.position[idx] + val;
              nextMesh = { ...snap, position: pos };
            } else if (activeModal.kind === 'scale') {
              const f = Math.max(0.05, Math.min(10, val));
              const sc: [number, number, number] = [...snap.scale];
              if (activeModal.axisLock === 'x') sc[0] = snap.scale[0] * f;
              else if (activeModal.axisLock === 'y') sc[2] = snap.scale[2] * f;
              else if (activeModal.axisLock === 'z') sc[1] = snap.scale[1] * f;
              else { sc[0] *= f; sc[1] *= f; sc[2] *= f; }
              nextMesh = { ...snap, scale: sc };
            } else if (activeModal.kind === 'rotate') {
              const rad = (val * Math.PI) / 180;
              const rot: [number, number, number] = [...snap.rotation];
              const idx = activeModal.axisLock === 'x' ? 0 : activeModal.axisLock === 'y' ? 2 : 1;
              rot[idx] = snap.rotation[idx] + rad;
              nextMesh = { ...snap, rotation: rot };
            }
            setScene(prev=>grouped(prev,{...prev,meshes:prev.meshes.map(m=>m.id===snap.id?nextMesh:m)}));
          }
          setModalTransform((prev) =>
            prev
              ? {
                  ...prev,
                  numericInput: nextNum,
                  deltaLabel: `${prev.kind.toUpperCase()} ${prev.axisLock ? `[${prev.axisLock.toUpperCase()}] ` : ''}=${nextNum || '0'}`,
                }
              : null
          );
          return;
        }
        return;
      }

      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !isEditable) {
        e.preventDefault();
        if (!e.repeat) setSheetOpen((open) => !open);
        return;
      }
      if (sheetOpen && key === 'escape') {
        e.preventDefault();
        setSheetOpen(false);
        return;
      }

      if(!e.ctrlKey && !e.metaKey && !e.altKey && (key==='home'||key==='f'||e.code==='NumpadDecimal')){
        e.preventDefault();
        setRequest({action:key==='home'||!curScene.selectedMeshId?'all':'selection'});
        return;
      }
      if(key==='escape') setTool(null);

      // Delete confirmation popover keys
      if (deleteMenuOpen) {
        if (key === 'enter' || key === 'd') {
          e.preventDefault();
          confirmDelete();
        } else if (key === 'escape') {
          e.preventDefault();
          setDeleteMenuOpen(false);
        }
        return;
      }

      if (key === 'escape') {
        setAddMenuOpen(false);
        setShadingPieOpen(false);
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      if (canAnimate && !mod && !e.shiftKey && !isEditable && !sheetOpen && !addMenuOpen && !shadingPieOpen) {
        if (e.code === 'Space' && !e.altKey) {
          // Buttons outside the sandbox, or reached with the keyboard, keep their own Space.
          const control = target?.closest('button,a,summary,[role=button]');
          if (control && (!pointerFocusRef.current || !containerRef.current?.contains(control))) return;
          e.preventDefault();
          if (!e.repeat) playPause();
          return;
        }
        if (key === 'i' && curScene.mode === 'object') {
          e.preventDefault();
          if (e.repeat) return;
          if (e.altKey) removeKeyframe();
          else addKeyframe();
          return;
        }
        if (timelineOpen && !e.altKey && /^Arrow/.test(e.key)) {
          e.preventDefault();
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') stepFrame(e.key === 'ArrowRight' ? 1 : -1);
          else jumpToKey(e.key === 'ArrowUp' ? 1 : -1);
          return;
        }
      }

      // Shift + A -> Add Mesh Menu
      if (e.shiftKey && !mod && key === 'a') {
        e.preventDefault();
        playMenuOpen(soundEnabled);
        setShadingPieOpen(false);
        setDeleteMenuOpen(false);
        setAddMenuOpen((v) => !v);
        return;
      }

      // Shift + S -> Snap selected mesh to World Origin
      if (e.shiftKey && !mod && key === 's') {
        e.preventDefault();
        if (!curScene.selectedMeshId) return;
        playGridSnap(soundEnabled);
        commitScene((prev) => ({
          ...prev,
          meshes: prev.meshes.map((m) =>
            selection(prev).includes(m.id) ? { ...m, position: [0, 0.5, 0] } : m
          ),
          lastAction: 'snap-origin',
        }), true);
        return;
      }

      // Shift + D -> Duplicate & Grab
      if (e.shiftKey && !mod && key === 'd') {
        e.preventDefault();
        const selected = curScene.meshes.find((m) => m.id === curScene.selectedMeshId);
        if (!selected) return;
        playGizmoGrab(soundEnabled);
        const clone: BlenderMesh = {
          ...selected,
          id: `${selected.type}-${Date.now()}`,
          name: `${selected.name.split('.')[0]}.${String(curScene.meshes.length + 1).padStart(3, '0')}`,
          position: [selected.position[0] + 0.35, selected.position[1], selected.position[2]],
          extrusions: [...selected.extrusions],
        };
        setScene((prev) => ({
          ...prev,
          meshes: [...prev.meshes,...prev.meshes.filter(m=>selection(prev).includes(m.id)&&m.id!==selected.id).map(m=>({...m,id:clone.id+'-'+m.id,name:m.name+'.copy',position:[m.position[0]+.35,m.position[1],m.position[2]] as BlenderMesh['position']})),clone],
          selectedIds:selection(prev).map(id=>id===selected.id?clone.id:clone.id+'-'+id),
          selectedMeshId: clone.id,
          mode: 'object',
        }));
        isDuplicateGrabRef.current = true;
        beginTransform({
          kind: 'grab',
          axisLock: null,
          startPointer: { ...pointerRef.current },
          snapshot: clone,
          deltaLabel: 'Duplicate & Grab — Move mouse & Left Click / Enter',
        });
        return;
      }

      // F6 -> Move between the viewport and the toolbar
      if (e.key === 'F6') {
        e.preventDefault();
        pointerFocusRef.current = false;
        const header = containerRef.current?.querySelector('.model-header');
        if (header?.contains(target)) target?.blur();
        else header?.querySelector<HTMLElement>('button:enabled')?.focus();
        return;
      }

      // Tab -> Toggle Object Mode / Edit Mode, unless the keyboard is moving through the controls
      if (e.key === 'Tab') {
        if (!pointerFocusRef.current && target?.closest('button, a, select, summary')) return;
        e.preventDefault();
        toggleMode();
        return;
      }

      // Alt + Z -> Toggle X-Ray
      if (e.altKey && key === 'z') {
        e.preventDefault();
        playToggleLatch(soundEnabled);
        commitScene((prev) => ({ ...prev, xray: !prev.xray, lastAction: 'toggle-xray' }));
        return;
      }

      // Alt + G / R / S -> Clear Location / Rotation / Scale
      if (e.altKey && !mod && (key === 'g' || key === 'r' || key === 's')) {
        if (!curScene.selectedMeshId) return;
        e.preventDefault();
        playWireSnap(soundEnabled);
        commitScene((prev) => ({
          ...prev,
          lastAction: `clear-${key}`,
          meshes: prev.meshes.map((m) =>
            !selection(prev).includes(m.id)
              ? m
              : key === 'g'
              ? { ...m, position: [0, 0.5, 0] }
              : key === 'r'
              ? { ...m, rotation: [0, 0, 0] }
              : { ...m, scale: [1, 1, 1] }
          ),
        }), true);
        return;
      }

      // H / Alt + H -> Hide selected / Unhide all
      if (key === 'h' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        playMenuOpen(soundEnabled);
        if (e.altKey) {
          commitScene((prev) => ({
            ...prev,
            lastAction: 'unhide-all',
            meshes: prev.meshes.map((m) => ({ ...m, hidden: false })),
          }));
        } else if (curScene.selectedMeshId) {
          commitScene((prev) => ({
            ...prev,
            lastAction: 'hide',
            meshes: prev.meshes.map((m) =>
              selection(prev).includes(m.id) ? { ...m, hidden: true } : m
            ),
          }));
        }
        return;
      }

      // I in Edit Mode -> Inset selected face
      if (key === 'i' && curScene.mode === 'edit' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const selected = curScene.meshes.find((m) => m.id === curScene.selectedMeshId);
        if (!selected) return;
        playGizmoGrab(soundEnabled);
        beginTransform({
          kind: 'inset',
          axisLock: null,
          startPointer: { ...pointerRef.current },
          snapshot: selected,
          insetAmount: 0.25,
          deltaLabel: 'Inset 25% — Drag or type number & Click / Enter',
        });
        return;
      }

      // E in Edit Mode -> Extrude selected face
      if (key === 'e' && curScene.mode === 'edit' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const selected = curScene.meshes.find((m) => m.id === curScene.selectedMeshId);
        if (!selected) return;
        playGizmoGrab(soundEnabled);
        beginTransform({
          kind: 'extrude',
          axisLock: null,
          startPointer: { ...pointerRef.current },
          snapshot: selected,
          extrudeDepth: 0.45,
          deltaLabel: 'Extrude +0.45m — Drag & Left Click / Enter',
        });
        return;
      }

      // G / R / S modal transforms
      if ((key === 'g' || key === 'r' || key === 's') && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        const selected = curScene.meshes.find((m) => m.id === curScene.selectedMeshId);
        if (!selected) return;
        e.preventDefault();
        playGizmoGrab(soundEnabled);
        const kind = key === 'g' ? 'grab' : key === 'r' ? 'rotate' : 'scale';
        isDuplicateGrabRef.current = false;
        beginTransform({
          kind,
          axisLock: null,
          startPointer: { ...pointerRef.current },
          snapshot: {
            ...selected,
            position: [...selected.position],
            rotation: [...selected.rotation],
            scale: [...selected.scale],
          },
          deltaLabel: `${kind.toUpperCase()} — Press X / Y / Z to lock axis`,
        });
        return;
      }

      // X or Delete -> Delete confirmation
      if ((key === 'x' || e.key === 'Delete') && !e.ctrlKey && !e.metaKey) {
        if (!curScene.selectedMeshId) return;
        e.preventDefault();
        playMenuOpen(soundEnabled);
        setAddMenuOpen(false);
        setShadingPieOpen(false);
        setDeleteMenuOpen(true);
        return;
      }

      // Z -> Shading Pie Menu
      if (key === 'z' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        playPieWhoosh(soundEnabled);
        setAddMenuOpen(false);
        setDeleteMenuOpen(false);
        setShadingPieOpen((v) => !v);
        return;
      }

      // Numpad 1 / 3 / 7 or top-row 1 / 3 / 7 -> Ortho Camera Views. Ctrl/Cmd + digit switches browser tabs.
      if (mod || e.altKey) return;
      if (e.code === 'Numpad1' || e.code === 'Digit1') {
        e.preventDefault();
        setCameraView('front');
        return;
      }
      if (e.code === 'Numpad3' || e.code === 'Digit3') {
        e.preventDefault();
        setCameraView('right');
        return;
      }
      if (e.code === 'Numpad7' || e.code === 'Digit7') {
        e.preventDefault();
        setCameraView('top');
        return;
      }
    };

    // Firefox presses a focused button on key-up even when key-down was handled.
    const handleKeyUp = (e: KeyboardEvent) => {
      if (!canAnimate || snapshot || dialogOpen() || e.code !== 'Space' || !(e.target instanceof HTMLButtonElement)) return;
      if (sheetOpen || addMenuOpen || shadingPieOpen || deleteMenuOpen) return;
      if (containerRef.current?.contains(e.target)) e.preventDefault();
    };

    const handlePointerFocus = () => { pointerFocusRef.current = true; };

    window.addEventListener('pointerdown', handlePointerFocus, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('pointerdown', handlePointerFocus, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    canAnimate,
    pause,
    playPause,
    addKeyframe,
    removeKeyframe,
    stepFrame,
    jumpToKey,
    timelineOpen,
    addMenuOpen,
    shadingPieOpen,
    restore,
    beginTransform,
    toggleMode,
    cancelModalTransform,
    commitScene,
    confirmDelete,
    confirmModalTransform,
    deleteMenuOpen,
    openRender,
    sheetOpen,
    snapshot,
    setCameraView,
    soundEnabled,
  ]);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        if (modalTransform) {
          e.preventDefault();
          cancelModalTransform();
        }
      }}
      {...files.dropHandlers}
      data-first-steps={initialScene?.guide?.[0]?.id.startsWith("asset-intro-")}
      style={{ '--accent': ACCENT } as React.CSSProperties}
      className="model-studio relative h-full w-full select-none overflow-hidden"
    >
      <div inert={!!modalTransform} className="model-header work-toolbar">
        <div>
          <IconButton label="Undo" shortcut="Ctrl+Z" side="right" data-guide="undo" disabled={!!modalTransform||!history.current.past.length} onClick={()=>restore(false)}><Undo2 aria-hidden /></IconButton>
          <IconButton label="Redo" shortcut="Ctrl+Shift+Z" disabled={!!modalTransform||!history.current.future.length} onClick={()=>restore(true)}><Redo2 aria-hidden /></IconButton>
          <span className="ui-divider" aria-hidden />
          <Button size="sm" data-guide="mode" icon={<Box aria-hidden />} disabled={!!modalTransform || !activeObject} onClick={toggleMode}>
            {scene.mode === 'edit' ? 'Edit Mode' : 'Object Mode'} <kbd className="ui-kbd">Tab</kbd>
          </Button>
          <Button
            size="sm"
            icon={<Eye aria-hidden />}
            aria-expanded={shadingPieOpen}
            title="Viewport shading (Z)"
            disabled={!!modalTransform}
            onClick={() => { setAddMenuOpen(false); setDeleteMenuOpen(false); playPieWhoosh(soundEnabled); setShadingPieOpen(v => !v); }}
          >
            <span className="capitalize @max-md:sr-only">{scene.shading}</span> <kbd className="ui-kbd">Z</kbd>
          </Button>
          <Button
            size="sm"
            data-guide="add"
            title="Add a mesh (Shift+A)"
            disabled={!!modalTransform}
            onClick={() => {
              setDeleteMenuOpen(false);
              setShadingPieOpen(false);
              setAddMenuOpen(v => !v);
            }}
          >
            + Mesh
          </Button>
          <span className="ui-divider" aria-hidden />
          <IconButton label="Grid" aria-pressed={showGrid} onClick={() => setShowGrid(v => !v)}><Grid3x3 aria-hidden /></IconButton>
          <IconButton
            label="X-Ray"
            shortcut="Alt+Z"
            aria-pressed={Boolean(scene.xray)}
            onClick={() => commitScene((prev) => ({ ...prev, xray: !prev.xray, lastAction: 'toggle-xray' }))}
          >
            <ScanEye aria-hidden />
          </IconButton>
          <IconButton
            label={`Light: ${lightingPreset}`}
            onClick={(e) => {
              blurOnClick(e);
              setLightingPreset((prev) =>
                prev === 'studio' ? 'clay' : prev === 'clay' ? 'neon' : 'studio'
              );
            }}
          >
            <Sun aria-hidden />
          </IconButton>
        </div>

        <div>
          <SegmentedTabs
            kind="filter"
            label="Camera view"
            value={scene.cameraPreset}
            items={VIEWS}
            onChange={(view) => {
              // Keys pressed next belong to the viewport.
              (document.activeElement as HTMLElement | null)?.blur();
              setCameraView(view);
            }}
          />
          <IconButton label="Focus" shortcut="F" disabled={!activeObject} onClick={()=>setRequest({action:'selection'})}><Focus aria-hidden /></IconButton>
          <IconButton label="Fit all" shortcut="Home" onClick={()=>setRequest({action:'all'})}><Maximize aria-hidden /></IconButton>
          <span className="ui-divider" aria-hidden />
          {canAnimate && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Film aria-hidden />}
              title="Animation timeline (Shift+F12)"
              aria-pressed={timelineOpen}
              aria-expanded={timelineOpen}
              aria-controls={timelineOpen ? 'blender-timeline' : undefined}
              onClick={(e) => { if (e.detail) blurOnClick(e); setTimelineOpen((open) => !open); }}
            >
              Timeline
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<Camera aria-hidden />} title="Render a snapshot (F12)" onClick={openRender}>Render</Button>
          <IconButton
            label="Keyboard shortcuts"
            shortcut="?"
            aria-expanded={sheetOpen}
            aria-controls={sheetOpen ? 'blender-shortcuts' : undefined}
            onClick={() => setSheetOpen((open) => !open)}
          >
            <Keyboard aria-hidden />
          </IconButton>
          <IconButton
            label="Reset 3D scene"
            onClick={(e) => {
              blurOnClick(e);
              setModalTransform(null);
              setQuery('');
              setTool(null);
              setRequest({action:'preset'});
              isDuplicateGrabRef.current=false;
              commitScene(()=>initialScene ?? createDefaultBlenderScene());
            }}
          >
            <RotateCcw aria-hidden />
          </IconButton>
          <Button size="sm" variant="ghost" className="phone-first" icon={<PanelRight aria-hidden />} data-guide="inspector" aria-pressed={inspector} onClick={()=>setInspector(v=>!v)}>Inspector</Button>
        </div>
      </div>

      <div inert={!!modalTransform} role="toolbar" aria-label="Modeling tools" className="model-tools">
        <button type="button" className="model-tool" title="Select" aria-label="Select" aria-pressed={!tool} onClick={()=>setTool(null)}><MousePointer2 aria-hidden /><span>Select</span></button>
        {([
          ['grab','Move','G',Move3D],['rotate','Rotate','R',Rotate3D],
          ['scale','Scale','S',Scaling],['extrude','Extrude','E',Box],['inset','Inset','I',SquareDashed]
        ] as const).map(([kind,label,key,Icon])=>
          <button data-guide={kind} key={kind} type="button" title={activeObject?.type==='imported'&&(kind==='extrude'||kind==='inset')?IMPORTED_HINT:label+' ('+key+')'} aria-label={label}
            aria-pressed={modalTransform ? modalTransform.kind===kind : scene.mode==='object' && tool===kind}
            disabled={!activeObject || !!modalTransform || ((kind==='extrude'||kind==='inset') && scene.mode!=='edit')}
            className="model-tool"
            onClick={e=>{
              if(!activeObject) return;
              blurOnClick(e);
              setShadingPieOpen(false);
              setAddMenuOpen(false);
              setDeleteMenuOpen(false);
              if(kind!=='extrude' && kind!=='inset' && scene.mode==='object'){
                setTool(prev=>prev===kind?null:kind);
                return;
              }
              isDuplicateGrabRef.current=false;
              beginTransform({kind,startPointer:{...pointerRef.current},snapshot:activeObject,
                axisLock:null,extrudeDepth:kind==='extrude'?0.45:undefined,
                insetAmount:kind==='inset'?0.25:undefined,
                deltaLabel:label+' · Move pointer or type value'});
            }}>
            <Icon aria-hidden /><span>{label}</span><kbd>{key}</kbd>
          </button>)}
        <span className="my-1 h-px shrink-0 bg-line-subtle" aria-hidden />
        <button type="button" className="model-tool" title="Snap: move 0.25 m, rotate 15°, scale 10%" aria-label="Snap" aria-pressed={snapEnabled} onClick={()=>setSnapEnabled(v=>!v)}><Grid2x2Check aria-hidden /><span>Snap</span></button>
        {hasGuide && <button type="button" className="model-tool" disabled={!guides} aria-label="Magnet: snap to the guide"
          title={guides?'Magnet: pull parts onto the outline while you drag. Typed values stay exact.':'Turn the target guide on to use the magnet.'}
          aria-pressed={guideSnap} onClick={()=>setGuideSnap(v=>!v)}><Magnet aria-hidden /><span>Magnet</span></button>}
      </div>
      {inspector && <div inert={!!modalTransform} className="model-properties">
        <section>
          <div className="flex items-center justify-between">
            <h2 className="ui-eyebrow">Objects · {scene.meshes.length}</h2>
            <IconButton label="Close inspector" side="left" className="-my-2 -mr-2" onClick={()=>setInspector(false)}><X aria-hidden /></IconButton>
          </div>
          {(scene.meshes.length>4||query) && <input type="search" aria-label="Filter objects" placeholder="Filter objects" value={query} onChange={e=>setQuery(e.target.value)} className="ui-input work-field mt-2"/>}
          <div className="-mx-1 mt-1.5 max-h-36 space-y-0.5 overflow-y-auto px-1 py-0.5">
            {scene.meshes.length === 0 ? (
              <p className="text-ink-3">The scene is empty. Press Shift + A to add a mesh.</p>
            ) : (
              scene.meshes.filter(m=>m.name.toLowerCase().includes(query.trim().toLowerCase())).map((m) => {
                const picked = selection(scene).includes(m.id);
                return (
                  <div key={m.id} className="flex items-center gap-1">
                    <button
                      data-guide={"obj-"+m.id} title="Double-click to focus"
                      aria-pressed={picked}
                      onDoubleClick={()=>setRequest({action:'selection'})}
                      type="button"
                      onClick={(e) => {
                        blurOnClick(e);
                        pickObject(m.id,e.shiftKey);
                      }}
                      className={`flex min-h-[30px] min-w-0 flex-1 items-center gap-2 rounded-lg border px-2 text-left text-[13px] transition-colors ${
                        picked ? 'border-line bg-accent-soft font-semibold text-ink' : 'border-transparent text-ink-2 hover:bg-surface-2'
                      } ${m.hidden ? 'line-through opacity-60' : ''}`}
                    >
                      <span className="size-2.5 shrink-0 rounded-sm" style={{background:m.color}}/><span className="truncate">{m.name}</span>
                    </button>
                    <button
                      type="button"
                      data-guide={"eye-"+m.id} title={m.hidden ? 'Show object' : 'Hide object (H)'}
                      aria-label={(m.hidden ? 'Show ' : 'Hide ') + m.name}
                      onClick={(e) => {
                        blurOnClick(e);
                        commitScene((prev) => ({
                          ...prev,
                          lastAction: m.hidden ? 'unhide' : 'hide',
                          meshes: prev.meshes.map((x) => (x.id === m.id ? { ...x, hidden: !x.hidden } : x)),
                        }));
                      }}
                      className="grid size-[30px] shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink"
                    >
                      {m.hidden ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                    </button>
                  </div>
                );
              })
            )}
          </div>
          {scene.reference&&<div className="mt-1 flex items-center gap-1 text-xs">
            <span className="min-w-0 flex-1 truncate" title={scene.reference.name}>{scene.reference.name} · view only, {scene.reference.triangles.toLocaleString('en')} triangles</span>
            <button type="button" className="rounded-lg p-1.5 hover:bg-surface-2" aria-label={scene.reference.hidden?'Show reference model':'Hide reference model'}
              onClick={()=>commitScene(p=>({...p,reference:p.reference&&{...p.reference,hidden:!p.reference.hidden}}))}>
              {scene.reference.hidden?<EyeOff className="size-4" aria-hidden />:<Eye className="size-4" aria-hidden />}
            </button>
            <button type="button" className="rounded-lg p-1.5 hover:bg-surface-2" aria-label="Remove reference model"
              onClick={()=>commitScene(p=>({...p,reference:undefined}))}><X className="size-4" aria-hidden /></button>
          </div>}
        </section>
        <section>
          <div className="grid auto-cols-fr grid-flow-col gap-1">
            <FileButton label="Open…" text={files.opening?'Opening':'Open'} Icon={FolderOpen} disabled={isExercise||files.opening} onClick={()=>files.pick()} />
            {!isExercise&&<FileButton label="Import model (.glb, .gltf)" text="Import" hint="Add a model as one part you can move, scale and color" Icon={Import} disabled={files.opening} onClick={()=>files.pick(true)} />}
            <FileButton label={exportStatus} text={{'Exporting...':'Exporting','Retry export':'Retry'}[exportStatus]??'Export'} Icon={Download} disabled={!scene.meshes.length||exportStatus==='Exporting...'} onClick={exportModel} />
            <FileButton label="Save scene (.kcscene.json)" text="Save" Icon={Save} disabled={!scene.meshes.length} onClick={files.save} />
          </div>
          {isExercise&&<p className="mt-2 text-xs text-ink-3">Files open in the Blender sandbox. Here you build the parts yourself.</p>}
          {files.input}
        </section>
        {scene.guide&&initialScene?.meshes.length===0&&<section className="space-y-1.5">
          <h2 className="ui-eyebrow">Build checklist</h2>
          {scene.guide.map((target,index)=>{
            const candidates=scene.meshes.filter(m=>!m.hidden&&m.type===target.type).map(m=>{
              const checks=modelChecks({...scene,meshes:[{...m,id:target.id}]},[target]);
              const distance=m.position.reduce((sum,v,j)=>sum+Math.abs(v-target.position[j]),0);
              return {checks,distance,complete:checks.every(([,ok])=>ok)};
            });
            const match=candidates.sort((a,b)=>Number(b.complete)-Number(a.complete)||a.distance-b.distance)[0];
            const next=match?.checks.find(([,ok])=>!ok)?.[0];
            return <div key={target.id} className="flex items-start gap-2">
              {match?.complete?<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" aria-label="Done" />:<Circle className="mt-0.5 size-4 shrink-0 text-ink-3" aria-label="To do" />}
              <div className="min-w-0">
                <div className={match?.complete?'text-ink-3':'font-semibold text-ink'}>{index+1}. {target.name} · {target.type}</div>
                {!match?.complete&&!target.id.startsWith("asset-intro-")&&<div className="ui-micro">XYZ {[target.position[0],target.position[2],target.position[1]].join(' / ')}<br/>Scale {[target.scale[0],target.scale[2],target.scale[1]].join(' / ')}<br/>{target.finish}{target.bevel?' · Bevel':''}{target.mirrorX?' · Mirror X':''}</div>}
                {next&&match.distance<.12&&<div className="text-xs text-warn">Check {next.toLowerCase()}</div>}
              </div>
            </div>;
          })}
          {scene.meshes.length===0&&<p className="text-ink">Press Shift + A to add your first shape.</p>}
        </section>}
        {activeObject && <>
        <section className="space-y-2.5">
          <input key={activeObject.id+activeObject.name} aria-label="Object name" className="ui-input work-field font-semibold" defaultValue={activeObject.name}
            maxLength={60} onKeyDown={e=>{
              if(e.key==='Escape') e.currentTarget.value=activeObject.name;
              if(e.key==='Enter'||e.key==='Escape') e.currentTarget.blur();
            }} onBlur={e=>{
              const name=e.currentTarget.value.trim()||activeObject.name;
              e.currentTarget.value=name;
              if(name!==activeObject.name) commitScene(prev=>({...prev,lastAction:'rename',meshes:prev.meshes.map(m=>m.id===activeObject.id?{...m,name}:m)}));
            }}/>
          <div className="grid grid-cols-[44px_repeat(3,minmax(0,1fr))] items-center gap-1.5">
            <h2 className="ui-eyebrow col-span-1">XYZ</h2>
            {/* The axis colours are Blender's own. */}
            {([['X','#ff8b95'],['Y','#8bdc8f'],['Z','#8bb8ff']] as const).map(([axis,color])=><span key={axis} className="ui-num text-center text-xs font-bold" style={{color}}>{axis}</span>)}
            {(['position','rotation','scale'] as const).map((field,i) =>
              <React.Fragment key={field}>
                <span className="text-[13px]">{['Move','Deg','Scale'][i]}</span>
                {[0,2,1].map(axis => {
                  const factor = field==='rotation' ? 180/Math.PI : 1;
                  const value = Number((activeObject[field][axis]*factor).toFixed(3));
                  return <input type="number" key={activeObject.id+field+axis+value}
                    data-guide={field+axis} aria-label={field+' '+['X','Z','Y'][axis]} step={field==='rotation'?5:0.1}
                    className="ui-input work-field"
                    defaultValue={value} disabled={!!modalTransform}
                    onFocus={e=>e.currentTarget.select()}
                    onKeyDown={e=>{
                      if(e.key==='Escape') e.currentTarget.value=String(value);
                      if(['Escape','Enter'].includes(e.key)) e.currentTarget.blur();
                    }}
                    onBlur={e=>{
                      const n=e.currentTarget.valueAsNumber;
                      e.currentTarget.value=String(value);
                      if(!Number.isFinite(n)||n===value||Math.abs(n)>10000||(field==='scale'&&n<.01)) return;
                      commitScene(prev=>({...prev,lastAction:'transform-'+field,meshes:prev.meshes.map(m=>{
                        if(m.id!==activeObject.id) return m;
                        const vector:[number,number,number]=[...m[field]];
                        vector[axis]=n/factor;
                        return {...m,[field]:vector};
                      })}));
                    }}/>;
                })}
              </React.Fragment>)}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button size="sm" icon={<Focus aria-hidden />} onClick={()=>setRequest({action:'selection'})}>Focus</Button>
            <Button size="sm" icon={<Trash2 aria-hidden />} data-guide="delete" onClick={()=>setDeleteMenuOpen(true)}>Delete</Button>
          </div>
          {hasGuide&&<div className="grid grid-cols-2 gap-1.5">
            <Button size="sm" className="px-1" aria-pressed={guides} onClick={()=>setGuides(v=>!v)}>Target guide {guides?'on':'off'}</Button>
            <Button size="sm" className="px-1" aria-label="Align part to guide" disabled={alignPartToGuide(scene)===scene} title="Match the position, rotation and scale of the outline"
              onClick={()=>{playGridSnap(soundEnabled);commitScene(p=>alignPartToGuide(p),true)}}>Align to guide</Button>
          </div>}
          <p className="text-xs text-ink-3 tabular-nums">{selection(scene).length} selected · Shift + click to group</p>
        </section>
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between"><h2 className="ui-eyebrow">Material</h2><span className="ui-micro">{activeObject.color}</span></div>
          <div className="flex justify-between px-0.5">
            {['#dbeafe','#64748b','#f97316','#facc15','#34d399','#38bdf8','#a78bfa'].map(color =>
              <button type="button" data-guide={"finish-"+color} key={color} title={color} aria-label={'Material '+color} disabled={!!modalTransform}
                className="size-6 rounded-full border border-line-strong ring-ink ring-offset-2 ring-offset-surface-1 aria-pressed:ring-2"
                aria-pressed={activeObject.color === color && scene.shading === 'material'} style={{background:color}}
                onClick={() => commitScene(prev => ({...prev, shading:'material', lastAction:'material-color',
                  meshes:prev.meshes.map(m => m.id === prev.selectedMeshId ? {...m,color} : m)}))}/>)}
          </div>
          <div className="flex flex-wrap gap-1.5">{finishes.map(([finish,color,roughness,metalness])=><Button size="sm" data-guide={"finish-"+finish} key={finish} className="gap-1.5 px-2 text-xs" icon={<span className="size-3 shrink-0 rounded-full border border-line-strong" style={{background:color}}/>} onClick={()=>commitScene(p=>({...p,shading:'material',meshes:p.meshes.map(m=>selection(p).includes(m.id)?{...m,finish,color,roughness,metalness}:m)}))}>{finish}</Button>)}</div>
          {([['Roughness','roughness',0.32],['Metalness','metalness',0.25]] as const).map(([label,field,initial])=>
            <label key={field} className="block">
              <span className="flex justify-between"><span>{label}</span><span className="ui-num text-xs">{(activeObject[field] ?? initial).toFixed(2)}</span></span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={activeObject[field] ?? initial}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  commitScene((prev) => ({
                    ...prev,
                    shading: 'material',
                    lastAction: field,
                    meshes: prev.meshes.map((m) => (m.id === activeObject.id ? { ...m, [field]: val } : m)),
                  }));
                }}
              />
            </label>)}
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              size="sm"
              aria-pressed={activeObject.shadeSmooth !== false}
              onClick={() =>
                commitScene((prev) => ({
                  ...prev,
                  lastAction: 'shade-smooth',
                  meshes: prev.meshes.map((m) =>
                    m.id === activeObject.id ? { ...m, shadeSmooth: !(m.shadeSmooth !== false) } : m
                  ),
                }))
              }
            >
              {activeObject.shadeSmooth === false ? 'Flat' : 'Smooth'}
            </Button>
            <Button
              size="sm"
              aria-pressed={Boolean(activeObject.wireOverlay)}
              onClick={() =>
                commitScene((prev) => ({
                  ...prev,
                  lastAction: 'wire-overlay',
                  meshes: prev.meshes.map((m) =>
                    m.id === activeObject.id ? { ...m, wireOverlay: !m.wireOverlay } : m
                  ),
                }))
              }
            >
              Wire
            </Button>
          </div>
        </section>
        <section className="space-y-2.5">
          <h2 className="ui-eyebrow">Modifier stack</h2>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              size="sm"
              data-guide="mirrorX" aria-pressed={Boolean(activeObject.mirrorX)}
              onClick={() =>
                commitScene((prev) => ({
                  ...prev,
                  lastAction: 'modifier-mirror',
                  meshes: prev.meshes.map((m) =>
                    m.id === activeObject.id ? { ...m, mirrorX: !m.mirrorX } : m
                  ),
                }))
              }
            >
              Mirror X
            </Button>
            {(['mirrorY','mirrorZ','bevel','subdivide'] as const).map(k=><Button size="sm" key={k} data-guide={k} aria-pressed={!!activeObject[k]} disabled={activeObject.type==='imported'&&!k.startsWith('mirror')} className="capitalize" onClick={()=>commitScene(p=>({...p,meshes:p.meshes.map(m=>m.id===activeObject.id?{...m,[k]:!m[k]}:m)}))}>{k.replace('mirror','Mirror ')}</Button>)}
            <Button
              size="sm"
              data-guide="array" aria-pressed={(activeObject.arrayCount ?? 1) > 1}
              onClick={() =>
                commitScene((prev) => ({
                  ...prev,
                  lastAction: 'modifier-array',
                  meshes: prev.meshes.map((m) =>
                    m.id === activeObject.id
                      ? { ...m, arrayCount: ((m.arrayCount ?? 1) % 5) + 1 }
                      : m
                  ),
                }))
              }
            >
              Array {activeObject.arrayCount ?? 1}×
            </Button>
          </div>
          <div className="grid grid-cols-[44px_repeat(3,minmax(0,1fr))] items-center gap-1.5">
            <span>Offset</span>
            {[0,2,1].map((axis,i)=><input key={activeObject.id+':'+axis+':'+activeObject.arrayOffset?.[axis]} aria-label={'Δ'+'XYZ'[i]} title={'Array offset '+'XYZ'[i]} className="ui-input work-field" type="number" step=".1" defaultValue={(activeObject.arrayOffset??[1.35,0,0])[axis]} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{const a:BlenderMesh['arrayOffset']=[...(activeObject.arrayOffset??[1.35,0,0])];if(!Number.isFinite(e.target.valueAsNumber))return;a[axis]=e.target.valueAsNumber;commitScene(p=>({...p,meshes:p.meshes.map(m=>m.id===activeObject.id?{...m,arrayOffset:a}:m)}))}}/>)}
          </div>
          {activeObject.geometry&&<p className="text-xs text-ink-3">Imported model, {activeObject.geometry.triangles.toLocaleString('en')} triangles. Edit Mode, Bevel and Subdivide only work on built-in shapes.</p>}
        </section>
        </>}
      </div>}

      {modalTransform && (
        <div className="ui-floating absolute bottom-4 left-1/2 z-30 flex w-max max-w-[96%] -translate-x-1/2 flex-wrap items-center gap-2.5 py-2 pl-4 pr-2">
          <span className="ui-num text-[13px] font-semibold text-ink">{modalTransform.deltaLabel}</span>
          {guideCue && <GuideCue label={guideCue.label} />}
          {!guideCue && <span className="hidden text-[13px] text-ink-3 sm:inline">Enter confirms, Esc cancels</span>}
          <Button size="sm" onClick={cancelModalTransform}>Cancel</Button>
          <Button size="sm" variant="primary" onClick={confirmModalTransform}>Apply</Button>
        </div>
      )}

      {/* A gizmo drag has no HUD of its own. */}
      {guideCue && !modalTransform && (
        <div className="pointer-events-none absolute bottom-14 left-1/2 z-30 -translate-x-1/2"><GuideCue label={guideCue.label} /></div>
      )}

      {addMenuOpen && (
        <div className="ui-floating absolute left-1/2 top-1/2 z-30 max-h-[calc(100%-1rem)] w-60 -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-1.5">
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <span className="ui-eyebrow">Add mesh</span> <kbd className="ui-kbd">Shift + A</kbd>
          </div>
          {PRIMITIVE_MENU.map((item) => (
            <button
              data-guide={"shape-"+item.type} key={item.type}
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                addPrimitive(item);
              }}
              className="menu-item"
            >
              {item.label}
              <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
            </button>
          ))}
          <div className="mt-1.5 border-t border-line-subtle pt-1.5">
            <div className="ui-eyebrow px-2.5 py-1">Starter scenes</div>
            {STARTER_KITS.map((kit) => (
              <button
                key={kit.id}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  playWireSnap(soundEnabled);
                  setAddMenuOpen(false);
                  const meshes = kitMeshes(kit);
                  commitScene((prev) => ({
                    ...prev,
                    shading: 'material',
                    meshes,
                    selectedIds: [],
                    selectedMeshId: meshes[0].id,
                    mode: 'object',
                    lastAction: `kit-${kit.id}`,
                  }));
                  setRequest({ action: 'all' });
                }}
                className="menu-item"
              >
                {kit.label} <span className="ui-micro shrink-0">{kit.parts.length} parts</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {deleteMenuOpen && (
        <div className="ui-floating absolute left-1/2 top-1/2 z-30 w-64 -translate-x-1/2 -translate-y-1/2 p-4">
          <p className="text-sm font-semibold text-ink">Delete the selected object?</p>
          <div className="mt-3 flex justify-end gap-2">
            <Button
              size="sm"
              variant="ghost"
              aria-label="Cancel"
              onClick={(e) => {
                blurOnClick(e);
                setDeleteMenuOpen(false);
              }}
            >
              Cancel <kbd className="ui-kbd">Esc</kbd>
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={(e) => {
                blurOnClick(e);
                confirmDelete();
              }}
            >
              Delete <kbd className="ui-kbd">Enter</kbd>
            </Button>
          </div>
        </div>
      )}

      {shadingPieOpen && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-canvas/50">
          <div className="relative grid h-56 w-80 max-w-full place-items-center">
            <div className="ui-floating grid size-20 place-items-center rounded-full text-[13px] font-semibold text-ink-2">Shading</div>
            {(
              [
                { mode: 'wireframe', label: 'Wireframe', pos: 'left-0 top-1/2 -translate-y-1/2' },
                { mode: 'solid', label: 'Solid', pos: 'right-0 top-1/2 -translate-y-1/2' },
                { mode: 'material', label: 'Material Preview', pos: 'bottom-0 left-1/2 -translate-x-1/2' },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.mode}
                aria-pressed={hoveredShading === opt.mode || scene.shading === opt.mode}
                onMouseEnter={() => setHoveredShading(opt.mode)}
                onClick={(e) => {
                  blurOnClick(e);
                  applyShading(opt.mode);
                }}
                className={`absolute shadow-2 ${opt.pos}`}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      {sheetOpen && <ShortcutSheet osMode={osMode} onClose={() => setSheetOpen(false)} />}
      {snapshot && <SnapshotModal image={snapshot.image} onClose={() => setSnapshot(null)} />}

      <div className="model-canvas">
      <BlenderViewport
        playing={playing} clockRef={clockRef} onPlayFrame={showFrame}
        tool={tool} request={request} snap={snapEnabled}
        snapTarget={guideActive?snapTarget:undefined} guideCue={guideCue} onGuideCue={showCue}
        reducedMotion={reducedMotion}
        reference={scene.reference&&!scene.reference.hidden?files.modelFor(scene.reference.id):null}
        onTransform={(mesh,action)=>commitScene(prev=>({...prev,lastAction:action,
          meshes:prev.meshes.map(m=>m.id===mesh.id?mesh:m)}))}
        modelRef={modelRef}
        captureRef={captureRef}
        showGrid={showGrid}
        xray={Boolean(scene.xray)}
        lightingPreset={lightingPreset}
        meshes={scene.meshes}
        selectedMeshId={scene.selectedMeshId}
        shading={scene.shading}
        mode={scene.mode}
        selectedFaceNormal={scene.selectedFaceNormal}
        cameraPreset={scene.cameraPreset}
        modalTransform={modalTransform}
        selectedIds={selection(scene)} guide={guides?scene.guide:undefined} onSelectMesh={(id,shift) => pickObject(id,Boolean(shift))}
        onSelectFace={(normal: FaceNormalTuple) =>
          setScene((prev) => ({ ...prev, selectedFaceNormal: normal }))
        }
        onViewportClick={() => {
          setAddMenuOpen(false);
          setShadingPieOpen(false);
        }}
      />
      {snapEnabled && (
        <span title="Snap is on: move 0.25 m, rotate 15°, scale 10%. Extrude snaps to 0.25 m and inset to 5%." className="model-chip ui-num absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5">
          <Grid2x2Check className="size-3.5 text-accent" aria-hidden />
          <span className="sr-only">Snap increments</span>
          0.25m · 15° · 10%
        </span>
      )}
      <div className="absolute right-2.5 top-2.5 z-10 flex flex-col items-end gap-1.5">
        <div className="model-chip flex gap-1">
          {([['X','right','Right view (3)','#ff8b95'],['Y','front','Front view (1)','#8bdc8f'],['Z','top','Top view (7)','#8bb8ff']] as const).map(([axis,view,title,color])=>
            <button key={axis} type="button" title={title} className="ui-num size-6 rounded-md text-xs font-bold hover:bg-surface-3" style={{color}} onClick={(e) => { blurOnClick(e); setCameraView(view); }}>{axis}</button>)}
        </div>
        <div className="model-chip pointer-events-none tabular-nums">
          {scene.meshes.filter((m) => !m.hidden).length} visible · {scene.cameraPreset}
        </div>
      </div>
      <FileNotice notice={files.notice} onDismiss={files.dismiss} />
      {files.dragging && <DropHint locked={isExercise} />}
      {!modalTransform && <div className="model-hint model-chip">
        {scene.mode==='edit'?'Select a face · E extrude · I inset · Tab exit':tool&&activeObject?
        'Drag a handle · Esc select · Alt+G/R/S clear · F focus':'Click to select · G/R/S then a number · Alt+Z X-ray · F focus'}
      </div>}
      </div>

      {canAnimate && timelineOpen && <TimelineBar
        ref={timelineRef}
        frame={frameOf(scene)}
        playing={playing}
        disabled={!!modalTransform}
        meshes={scene.meshes}
        selectedIds={selection(scene)}
        unkeyed={scene.meshes.some(m=>selection(scene).includes(m.id)&&hasUnkeyedChange(m,frameOf(scene)))}
        onFrame={goToFrame}
        onStep={stepFrame}
        onJump={jumpToKey}
        onPlay={playPause}
        onInsert={addKeyframe}
        onDelete={removeKeyframe}
        onSelect={pickObject}
        onClose={()=>setTimelineOpen(false)}
      />}
    </div>
  );
}
