'use client';
import {useReport} from "@/components/lesson/liveFeed";
import {modelAdvice} from "@/data/lessons/liveCoach";

import {modelChecks} from '@/data/lessons/workshops';
import {alignPartToGuide,guidePartFor} from '@/data/lessons/assist';
import {downloadBlob} from '@/lib/download';
import {useReducedMotion} from '@/hooks/useReducedMotion';
import {grouped,selection,selectMesh,finishes} from './groups';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Move3D, Rotate3D, Scaling, Box, Eye, EyeOff, Layers, RotateCcw, Trash2, SquareDashed, Camera, Keyboard, Magnet, FolderOpen, Save, Download, Import, Film, X } from 'lucide-react';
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

function GuideCue({ label }: { label: string }) {
  return (
    <span role="status" className="flex items-center gap-1.5 rounded-lg border border-teal-300/70 bg-teal-950 px-2 py-1 font-mono text-xs font-bold text-teal-200">
      <Magnet className="h-3.5 w-3.5" aria-hidden />
      On guide · {label}
    </span>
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
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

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
          // Buttons outside the sandbox keep their own Space.
          const control = target?.closest('button,a,summary,[role=button]');
          if (control && !containerRef.current?.contains(control)) return;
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

      // Tab -> Toggle Object Mode / Edit Mode
      if (e.key === 'Tab') {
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

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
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
      data-first-steps={initialScene?.guide?.[0]?.id.startsWith("asset-intro-")} className="model-studio relative w-full h-full bg-[#141822] overflow-hidden select-none"
    >
      {/* Blender 4.x Top Viewport Header */}
      <div inert={!!modalTransform} className="model-header z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center max-w-full overflow-x-auto whitespace-nowrap gap-1.5 pointer-events-auto">
          <button disabled={!!modalTransform || !activeObject} data-guide="mode" onClick={toggleMode} className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 text-orange-300 border-orange-400/30">
            <Box className="w-3.5 h-3.5" />
            {scene.mode === 'edit' ? 'Edit Mode' : 'Object Mode'}
            <kbd className="ml-1 px-1 py-0.5 text-[10px] rounded bg-white/10 text-slate-200 font-mono">
              Tab
            </kbd>
          </button>
          {snapEnabled && (
            <span
              title="Snap is on: move 0.25 m, rotate 15°, scale 10%. Extrude snaps to 0.25 m and inset to 5%."
              className="flex shrink-0 items-center gap-1 rounded-lg border border-orange-400/50 bg-orange-500/20 px-2 py-1 font-mono text-[11px] font-semibold text-orange-200"
            >
              <Magnet className="h-3 w-3" aria-hidden />
              <span className="sr-only">Snap increments</span>
              0.25m · 15° · 10%
            </span>
          )}

          <button disabled={!!modalTransform} onClick={() => { setAddMenuOpen(false); setDeleteMenuOpen(false); playPieWhoosh(soundEnabled); setShadingPieOpen(v => !v); }} className="liquid-glass px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 text-slate-200">
            <Eye className="w-3.5 h-3.5 text-cyan-400" />
            <span className="capitalize">{scene.shading}</span>
            <kbd className="ml-1 px-1 py-0.5 text-[10px] rounded bg-white/10 text-slate-300 font-mono">
              Z
            </kbd>
          </button>
          <button data-guide="add" disabled={!!modalTransform} className="studio-tool" onClick={() => {
            setDeleteMenuOpen(false);
            setShadingPieOpen(false);
            setAddMenuOpen(v => !v);
          }}>+ Mesh</button>
          <button className="studio-tool" data-guide="inspector" aria-pressed={inspector} onClick={()=>setInspector(v=>!v)}>Inspector</button>
          {canAnimate && <button
            type="button"
            className="studio-tool flex items-center gap-1.5"
            title="Animation timeline (Shift+F12)"
            aria-pressed={timelineOpen}
            aria-expanded={timelineOpen}
            aria-controls={timelineOpen ? 'blender-timeline' : undefined}
            onClick={(e) => { blurOnClick(e); setTimelineOpen((open) => !open); }}
          >
            <Film className="h-3.5 w-3.5" aria-hidden />Timeline
          </button>}
          <button className="studio-tool" aria-pressed={showGrid} onClick={() => setShowGrid(v => !v)}>Grid</button>
          <button
            className="studio-tool"
            title="Toggle X-Ray (Alt+Z)"
            aria-pressed={Boolean(scene.xray)}
            onClick={() => commitScene((prev) => ({ ...prev, xray: !prev.xray, lastAction: 'toggle-xray' }))}
          >
            X-Ray
          </button>
          <button
            type="button"
            className="studio-tool capitalize"
            title="Cycle Viewport Lighting Preset (Studio / Clay / Neon)"
            onClick={(e) => {
              blurOnClick(e);
              setLightingPreset((prev) =>
                prev === 'studio' ? 'clay' : prev === 'clay' ? 'neon' : 'studio'
              );
            }}
          >
            Light: {lightingPreset}
          </button>
        </div>

        <div className="flex items-center gap-1 pointer-events-auto overflow-auto whitespace-nowrap">
          <button type="button" className="studio-tool flex items-center gap-1.5" title="Render a snapshot (F12)" onClick={openRender}>
            <Camera className="h-3.5 w-3.5" aria-hidden />
            Render
            <kbd className="font-mono text-[10px] text-slate-300">F12</kbd>
          </button>
          <button
            type="button"
            className="studio-tool flex items-center gap-1.5"
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
            aria-expanded={sheetOpen}
            aria-controls={sheetOpen ? 'blender-shortcuts' : undefined}
            onClick={() => setSheetOpen((open) => !open)}
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden />
            <kbd className="font-mono text-[10px] text-slate-300">?</kbd>
          </button>
          <button disabled={!activeObject} className="studio-tool" title="Frame selection (F)" onClick={()=>setRequest({action:'selection'})}>Focus</button>
          <button className="studio-tool" title="Frame scene (Home)" onClick={()=>setRequest({action:'all'})}>Fit all</button>
          {(
            [
              { id: 'perspective', label: 'Persp' },
              { id: 'front', label: 'Front [1]' },
              { id: 'right', label: 'Right [3]' },
              { id: 'top', label: 'Top [7]' },
            ] as const
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setCameraView(v.id);
              }}
              className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border transition ${
                scene.cameraPreset === v.id
                  ? 'bg-orange-500/25 border-orange-400/60 text-orange-200'
                  : 'liquid-glass text-slate-300 hover:text-white'
              }`}
            >
              {v.label}
            </button>
          ))}

          <button
            type="button"
            title="Reset 3D Scene"
            onClick={(e) => {
              blurOnClick(e);
              setModalTransform(null);
              setQuery('');
              setTool(null);
              setRequest({action:'preset'});
              isDuplicateGrabRef.current=false;
              commitScene(()=>initialScene ?? createDefaultBlenderScene());
            }}
            className="liquid-glass p-1.5 rounded-lg text-slate-300 hover:text-white transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div inert={!!modalTransform} role="toolbar" aria-label="Modeling tools" className="model-tools overflow-auto z-10 gap-1 p-1.5">
        <div className="flex gap-1">
          <button className="studio-tool !px-2 disabled:opacity-40" disabled={!!modalTransform||!history.current.past.length} title="Undo (Ctrl+Z)" data-guide="undo" aria-label="Undo" onClick={()=>restore(false)}>↶</button>
          <button className="studio-tool !px-2 disabled:opacity-40" disabled={!!modalTransform||!history.current.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" onClick={()=>restore(true)}>↷</button>
        </div>
        <button className="studio-tool" aria-pressed={!tool} onClick={()=>setTool(null)}>Select</button>
        <button className="studio-tool" title="Move 0.25 m · Rotate 15° · Scale 10%" aria-pressed={snapEnabled} onClick={()=>setSnapEnabled(v=>!v)}>Snap</button>
        {hasGuide && <button className="studio-tool disabled:opacity-40" disabled={!guides} aria-label="Magnet: snap to the guide"
          title={guides?'Pull parts onto the outline while you drag. Typed values stay exact.':'Turn the target guide on to use the magnet.'}
          aria-pressed={guideSnap} onClick={()=>setGuideSnap(v=>!v)}>Magnet</button>}
        {([
          ['grab','Move','G',Move3D],['rotate','Rotate','R',Rotate3D],
          ['scale','Scale','S',Scaling],['extrude','Extrude','E',Box],['inset','Inset','I',SquareDashed]
        ] as const).map(([kind,label,key,Icon])=>
          <button data-guide={kind} key={kind} type="button" title={activeObject?.type==='imported'&&(kind==='extrude'||kind==='inset')?IMPORTED_HINT:label+' ('+key+')'} aria-label={label}
            aria-pressed={modalTransform ? modalTransform.kind===kind : scene.mode==='object' && tool===kind}
            disabled={!activeObject || !!modalTransform || ((kind==='extrude'||kind==='inset') && scene.mode!=='edit')}
            className="p-2 flex items-center gap-2 text-xs rounded-lg text-slate-200 hover:bg-white/10 aria-pressed:bg-orange-500/30 disabled:opacity-40"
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
            <Icon size={17}/><span className="hidden lg:block">{label}</span>
            <kbd className="ml-auto text-[10px] text-orange-300">{key}</kbd>
          </button>)}
      </div>
      {/* Mini Outliner */}
      {inspector && <div inert={!!modalTransform} className="model-properties z-20 overflow-auto p-3 text-xs">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-bold text-slate-400 mb-1.5 px-1">
          <Layers className="w-3 h-3 text-orange-400" />
          Objects · {scene.meshes.length}
          <button className="ml-auto text-base" aria-label="Close inspector" onClick={()=>setInspector(false)}>×</button>
        </div>
        {(scene.meshes.length>4||query) && <input type="search" aria-label="Filter objects" placeholder="Filter objects" value={query} onChange={e=>setQuery(e.target.value)} className="rounded-lg w-full bg-slate-950 p-2 mb-2"/>}
        <div className="space-y-1 max-h-36 overflow-y-auto">
          {scene.meshes.length === 0 ? (
            <div className="text-[11px] text-slate-500 px-1 italic">Empty (Shift+A)</div>
          ) : (
            scene.meshes.filter(m=>m.name.toLowerCase().includes(query.trim().toLowerCase())).map((m) => (
              <div key={m.id} className="flex items-center gap-1">
                <button
                  data-guide={"obj-"+m.id} title="Double-click to focus"
                  aria-pressed={selection(scene).includes(m.id)}
                  onDoubleClick={()=>setRequest({action:'selection'})}
                  type="button"
                  onClick={(e) => {
                    blurOnClick(e);
                    pickObject(m.id,e.shiftKey);
                  }}
                  className={`flex-1 text-left px-2 py-1 rounded-md font-mono text-[11px] truncate transition ${
                    selection(scene).includes(m.id)
                      ? 'bg-orange-500/25 text-orange-200 border border-orange-400/40'
                      : 'text-slate-300 hover:bg-white/5'
                  } ${m.hidden ? 'opacity-45 line-through' : ''}`}
                >
                  <span className="inline-block size-2.5 rounded mr-2" style={{background:m.color}}/>{m.name}
                </button>
                <button
                  type="button"
                  data-guide={"eye-"+m.id} title={m.hidden ? 'Show object' : 'Hide object (H)'}
                  onClick={(e) => {
                    blurOnClick(e);
                    commitScene((prev) => ({
                      ...prev,
                      lastAction: m.hidden ? 'unhide' : 'hide',
                      meshes: prev.meshes.map((x) => (x.id === m.id ? { ...x, hidden: !x.hidden } : x)),
                    }));
                  }}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10"
                >
                  {m.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                </button>
              </div>
            ))
          )}
        </div>
        {scene.reference&&<div className="mt-1 flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-1 text-[11px] text-sky-100">
          <span className="min-w-0 flex-1 truncate" title={scene.reference.name}>{scene.reference.name} · view only, {scene.reference.triangles.toLocaleString('en')} triangles</span>
          <button type="button" className="rounded p-1 hover:bg-white/10" aria-label={scene.reference.hidden?'Show reference model':'Hide reference model'}
            onClick={()=>commitScene(p=>({...p,reference:p.reference&&{...p.reference,hidden:!p.reference.hidden}}))}>
            {scene.reference.hidden?<EyeOff className="h-3 w-3"/>:<Eye className="h-3 w-3"/>}
          </button>
          <button type="button" className="rounded p-1 hover:bg-white/10" aria-label="Remove reference model"
            onClick={()=>commitScene(p=>({...p,reference:undefined}))}><X className="h-3 w-3"/></button>
        </div>}
        <div className="my-1 grid grid-cols-2 gap-1">
          <button type="button" className="studio-tool flex items-center justify-center gap-1.5 disabled:opacity-50" disabled={isExercise||files.opening} onClick={()=>files.pick()}>
            <FolderOpen className="h-3.5 w-3.5" aria-hidden />{files.opening?'Opening…':'Open…'}
          </button>
          <button type="button" className="studio-tool flex items-center justify-center gap-1.5 disabled:opacity-50" disabled={!scene.meshes.length||exportStatus==='Exporting...'} onClick={exportModel}>
            <Download className="h-3.5 w-3.5" aria-hidden />{exportStatus}
          </button>
          {!isExercise&&<button type="button" className="studio-tool col-span-2 flex items-center justify-center gap-1.5 disabled:opacity-50" disabled={files.opening} title="Add a model as one part you can move, scale and color" onClick={()=>files.pick(true)}>
            <Import className="h-3.5 w-3.5" aria-hidden />Import model (.glb, .gltf)
          </button>}
          <button type="button" className="studio-tool col-span-2 flex items-center justify-center gap-1.5 disabled:opacity-50" disabled={!scene.meshes.length} onClick={files.save}>
            <Save className="h-3.5 w-3.5" aria-hidden />Save scene (.kcscene.json)
          </button>
        </div>
        {isExercise&&<p className="px-1 pb-1 text-[11px] text-slate-300">Files open in the Blender sandbox. Here you build the parts yourself.</p>}
        {files.input}
        {scene.guide&&initialScene?.meshes.length===0&&<div className="rounded-xl p-2 bg-slate-950/70 text-xs space-y-1">
          <strong className="text-slate-100">Build checklist</strong>
          {scene.guide.map((target,index)=>{
            const candidates=scene.meshes.filter(m=>!m.hidden&&m.type===target.type).map(m=>{
              const checks=modelChecks({...scene,meshes:[{...m,id:target.id}]},[target]);
              const distance=m.position.reduce((sum,v,j)=>sum+Math.abs(v-target.position[j]),0);
              return {checks,distance,complete:checks.every(([,ok])=>ok)};
            });
            const match=candidates.sort((a,b)=>Number(b.complete)-Number(a.complete)||a.distance-b.distance)[0];
            const next=match?.checks.find(([,ok])=>!ok)?.[0];
            return <div key={target.id} className={match?.complete?'text-teal-300':'text-slate-300'}>
              {match?.complete?'✓ ':'○ '}{index+1}. {target.name} · {target.type}
              {!match?.complete&&!target.id.startsWith("asset-intro-")&&<div className="pl-3 text-sky-200 leading-relaxed">XYZ {[target.position[0],target.position[2],target.position[1]].join(' / ')}<br/>Scale {[target.scale[0],target.scale[2],target.scale[1]].join(' / ')}<br/>{target.finish}{target.bevel?' · Bevel':''}{target.mirrorX?' · Mirror X':''}</div>}
              {next&&match.distance<.12&&<div className="pl-3 text-amber-200">Check {next.toLowerCase()}</div>}
            </div>;
          })}
          {scene.meshes.length===0&&<p className="text-orange-200">Press Shift + A to add your first shape.</p>}
        </div>}
        {activeObject && <div className="border-t border-white/10 mt-2 pt-2 space-y-2 px-1">
          <input key={activeObject.id+activeObject.name} aria-label="Object name" className="rounded-lg bg-black/30 px-2 py-2 text-white font-bold w-full" defaultValue={activeObject.name}
            maxLength={60} onKeyDown={e=>{
              if(e.key==='Escape') e.currentTarget.value=activeObject.name;
              if(e.key==='Enter'||e.key==='Escape') e.currentTarget.blur();
            }} onBlur={e=>{
              const name=e.currentTarget.value.trim()||activeObject.name;
              e.currentTarget.value=name;
              if(name!==activeObject.name) commitScene(prev=>({...prev,lastAction:'rename',meshes:prev.meshes.map(m=>m.id===activeObject.id?{...m,name}:m)}));
            }}/>
          <div className="flex gap-1">
            <button className="studio-tool flex-1" onClick={()=>setRequest({action:'selection'})}>Focus</button>
            <button className="studio-tool flex-1" data-guide="delete" onClick={()=>setDeleteMenuOpen(true)}>Delete</button>
          </div>
          <div className="text-xs font-bold text-white">Transform</div>
          <div className="grid grid-cols-4 gap-1 text-right font-mono text-[10px] text-slate-300">
            <span/><span className="text-red-300">X</span><span className="text-green-300">Y</span><span className="text-blue-300">Z</span>
            {(['position','rotation','scale'] as const).map((field,i) =>
              <React.Fragment key={field}>
                <span className="text-left">{['Move','Deg','Scale'][i]}</span>
                {[0,2,1].map(axis => {
                  const factor = field==='rotation' ? 180/Math.PI : 1;
                  const value = Number((activeObject[field][axis]*factor).toFixed(3));
                  return <input type="number" key={activeObject.id+field+axis+value}
                    data-guide={field+axis} aria-label={field+' '+['X','Z','Y'][axis]} step={field==='rotation'?5:0.1}
                    className="min-w-0 rounded bg-black/35 text-center py-1 text-xs focus:bg-orange-950"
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
          <div className="text-[11px] text-slate-300">Material · {activeObject.color}</div>
          <div className="flex justify-between">
            {['#dbeafe','#64748b','#f97316','#facc15','#34d399','#38bdf8','#a78bfa'].map(color =>
              <button data-guide={"finish-"+color} key={color} title={color} aria-label={'Material '+color} disabled={!!modalTransform}
                className="size-4 rounded-full aria-pressed:ring-2 ring-white ring-offset-2 ring-offset-slate-900"
                aria-pressed={activeObject.color === color && scene.shading === 'material'} style={{background:color}}
                onClick={() => commitScene(prev => ({...prev, shading:'material', lastAction:'material-color',
                  meshes:prev.meshes.map(m => m.id === prev.selectedMeshId ? {...m,color} : m)}))}/>)}
          </div>
          {/* Surface & Shading Controls */}
          <div className="border-t border-white/10 pt-2 space-y-2">
            <div className="flex gap-1">
              <button
                type="button"
                className="studio-tool flex-1 !py-1 text-[11px]"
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
              </button>
              <button
                type="button"
                className="studio-tool flex-1 !py-1 text-[11px]"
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
              </button>
            </div>
            <label className="block space-y-0.5 text-[10px] text-slate-300">
              <div className="flex justify-between"><span>Roughness</span><span>{(activeObject.roughness ?? 0.32).toFixed(2)}</span></div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={activeObject.roughness ?? 0.32}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  commitScene((prev) => ({
                    ...prev,
                    shading: 'material',
                    lastAction: 'roughness',
                    meshes: prev.meshes.map((m) => (m.id === activeObject.id ? { ...m, roughness: val } : m)),
                  }));
                }}
                className="w-full accent-orange-400"
              />
            </label>
            <label className="block space-y-0.5 text-[10px] text-slate-300">
              <div className="flex justify-between"><span>Metalness</span><span>{(activeObject.metalness ?? 0.25).toFixed(2)}</span></div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={activeObject.metalness ?? 0.25}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  commitScene((prev) => ({
                    ...prev,
                    shading: 'material',
                    lastAction: 'metalness',
                    meshes: prev.meshes.map((m) => (m.id === activeObject.id ? { ...m, metalness: val } : m)),
                  }));
                }}
                className="w-full accent-sky-400"
              />
            </label>
          </div>
          <div className="text-xs text-slate-300">{selection(scene).length} selected · Shift + click to group</div>
          {hasGuide&&<div className="grid grid-cols-2 gap-1">
            <button className="studio-tool" aria-pressed={guides} onClick={()=>setGuides(v=>!v)}>Target guide {guides?'on':'off'}</button>
            <button className="studio-tool disabled:opacity-50" disabled={alignPartToGuide(scene)===scene} title="Match the position, rotation and scale of the outline"
              onClick={()=>{playGridSnap(soundEnabled);commitScene(p=>alignPartToGuide(p),true)}}>Align part to guide</button>
          </div>}
          <div className="grid grid-cols-2 gap-1">{finishes.map(([finish,color,roughness,metalness])=><button data-guide={"finish-"+finish} key={finish} className="studio-tool text-xs" style={{borderLeft:'4px solid '+color}} onClick={()=>commitScene(p=>({...p,shading:'material',meshes:p.meshes.map(m=>selection(p).includes(m.id)?{...m,finish,color,roughness,metalness}:m)}))}>{finish}</button>)}</div>
          <div className="border-t border-white/10 pt-2 space-y-1.5">
            <div className="text-xs font-bold text-white">Modifier stack</div>
            <div className="grid grid-cols-2 gap-1">{(['mirrorY','mirrorZ','bevel','subdivide'] as const).map(k=><button key={k} data-guide={k} aria-pressed={!!activeObject[k]} disabled={activeObject.type==='imported'&&!k.startsWith('mirror')} className="studio-tool capitalize aria-pressed:text-cyan-300 disabled:opacity-40" onClick={()=>commitScene(p=>({...p,meshes:p.meshes.map(m=>m.id===activeObject.id?{...m,[k]:!m[k]}:m)}))}>{k.replace('mirror','Mirror ')}</button>)}</div>
            {activeObject.geometry&&<p className="text-[11px] text-slate-300">Imported model, {activeObject.geometry.triangles.toLocaleString('en')} triangles. Edit Mode, Bevel and Subdivide only work on built-in shapes.</p>}
            <div className="flex gap-1">{[0,2,1].map((axis,i)=><label key={axis} className="min-w-0 text-xs">Δ{'XYZ'[i]}<input className="w-full bg-slate-800 rounded p-1" type="number" step=".1" key={activeObject.id+':'+activeObject.arrayOffset?.[axis]} defaultValue={(activeObject.arrayOffset??[1.35,0,0])[axis]} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{const a:BlenderMesh['arrayOffset']=[...(activeObject.arrayOffset??[1.35,0,0])];if(!Number.isFinite(e.target.valueAsNumber))return;a[axis]=e.target.valueAsNumber;commitScene(p=>({...p,meshes:p.meshes.map(m=>m.id===activeObject.id?{...m,arrayOffset:a}:m)}))}}/></label>)}</div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="studio-tool flex-1 !py-1 text-[11px]"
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
              </button>
              <button
                type="button"
                className="studio-tool flex-1 !py-1 text-[11px]"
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
              </button>
            </div>
          </div>
        </div>}
      </div>}

      {/* Active Modal Transform HUD Pill */}
      {modalTransform && (
        <div className="absolute bottom-4 max-w-[96%] w-max left-1/2 -translate-x-1/2 z-30 liquid-glass-strong px-4 py-2 rounded-xl border-orange-400/50 flex flex-wrap items-center gap-3 text-xs font-mono text-orange-200 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-orange-400 animate-ping" />
          <span className="font-bold">{modalTransform.deltaLabel}</span>
          {guideCue && <GuideCue label={guideCue.label} />}
          <button className="studio-tool" onClick={confirmModalTransform}>Apply</button>
          <button className="studio-tool" onClick={cancelModalTransform}>Cancel</button>
          {!guideCue && <span className="text-slate-400 hidden sm:inline">
            LMB / Enter: Confirm • RMB / Esc: Cancel
          </span>}
        </div>
      )}

      {/* A gizmo drag has no HUD of its own. */}
      {guideCue && !modalTransform && (
        <div className="pointer-events-none absolute bottom-14 left-1/2 z-30 -translate-x-1/2"><GuideCue label={guideCue.label} /></div>
      )}

      {/* Shift + A Floating Add Mesh Menu */}
      {addMenuOpen && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-56 liquid-glass-strong rounded-2xl p-2 shadow-2xl border-orange-400/35">
          <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-300 border-b border-white/10 mb-1">
            Add Mesh (Shift + A)
          </div>
          <div className="space-y-0.5">
            {PRIMITIVE_MENU.map((item) => (
              <button
                data-guide={"shape-"+item.type} key={item.type}
                type="button"
                onClick={(e) => {
                  blurOnClick(e);
                  addPrimitive(item);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-100 hover:bg-orange-500/25 hover:text-orange-100 transition"
              >
                <span>{item.label}</span>
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
              </button>
            ))}
          </div>
          <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-0.5">
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              Starter Scene Kits
            </div>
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
                className="w-full flex justify-between text-left px-3 py-1.5 rounded-xl text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 transition"
              >
                {kit.label} <span className="font-normal text-slate-300">{kit.parts.length} parts</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* X / Delete Confirmation Popover */}
      {deleteMenuOpen && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-60 liquid-glass-strong rounded-2xl p-3 border-rose-400/45 shadow-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-rose-300 mb-2">
            <Trash2 className="w-4 h-4" />
            Delete Selected Object?
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                confirmDelete();
              }}
              className="flex-1 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition"
            >
              Delete (Enter)
            </button>
            <button
              type="button"
              onClick={(e) => {
                blurOnClick(e);
                setDeleteMenuOpen(false);
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold transition"
            >
              Esc
            </button>
          </div>
        </div>
      )}

      {/* Z Radial Shading Pie Menu */}
      {shadingPieOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/25 backdrop-blur-[2px]">
          <div className="relative w-72 h-56 flex items-center justify-center">
            <div className="w-16 h-16 rounded-full liquid-glass-strong flex items-center justify-center text-[11px] font-bold text-slate-200 border-cyan-400/40">
              Shading
            </div>
            {(
              [
                {
                  mode: 'wireframe' as ShadingMode,
                  label: 'Wireframe',
                  pos: 'left-0 top-1/2 -translate-y-1/2',
                },
                {
                  mode: 'solid' as ShadingMode,
                  label: 'Solid',
                  pos: 'right-0 top-1/2 -translate-y-1/2',
                },
                {
                  mode: 'material' as ShadingMode,
                  label: 'Material Preview',
                  pos: 'bottom-0 left-1/2 -translate-x-1/2',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.mode}
                type="button"
                onMouseEnter={() => setHoveredShading(opt.mode)}
                onClick={(e) => {
                  blurOnClick(e);
                  applyShading(opt.mode);
                }}
                className={`absolute ${opt.pos} px-3.5 py-2 rounded-xl text-xs font-bold border transition ${
                  hoveredShading === opt.mode || scene.shading === opt.mode
                    ? 'bg-cyan-500/35 border-cyan-300 text-white scale-105 shadow-[0_0_20px_rgba(34,211,238,0.4)]'
                    : 'liquid-glass-strong text-slate-200 hover:border-cyan-400/60'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {sheetOpen && <ShortcutSheet osMode={osMode} onClose={() => setSheetOpen(false)} />}
      {snapshot && <SnapshotModal image={snapshot.image} onClose={() => setSnapshot(null)} />}

      {/* 3D React Three Fiber Canvas */}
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
      {/* Top-Right Blender 4.x XYZ Axis Orientation Gizmo & Scene Stats */}
      <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-end gap-1.5 pointer-events-auto">
        <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-950/75 border border-white/10 text-[10px] font-mono font-extrabold">
          <button type="button" onClick={(e) => { blurOnClick(e); setCameraView('right'); }} title="Right View (3)" className="w-5 h-5 rounded-full bg-red-500/85 hover:bg-red-400 text-white">X</button>
          <button type="button" onClick={(e) => { blurOnClick(e); setCameraView('front'); }} title="Front View (1)" className="w-5 h-5 rounded-full bg-emerald-500/85 hover:bg-emerald-400 text-white">Y</button>
          <button type="button" onClick={(e) => { blurOnClick(e); setCameraView('top'); }} title="Top View (7)" className="w-5 h-5 rounded-full bg-sky-500/85 hover:bg-sky-400 text-white">Z</button>
        </div>
        <div className="px-2 py-0.5 rounded-lg bg-slate-950/65 text-[10px] font-mono text-slate-300 pointer-events-none">
          Objs {scene.meshes.filter((m) => !m.hidden).length} · {scene.cameraPreset.toUpperCase()}
        </div>
      </div>
      <FileNotice notice={files.notice} onDismiss={files.dismiss} />
      {files.dragging && <DropHint locked={isExercise} />}
      {!modalTransform && <div className="model-hint pointer-events-none">
        {scene.mode==='edit'?'Select a face · E Extrude · I Inset · Tab Exit':tool&&activeObject?
        'Drag handle · Esc Select · Alt+G/R/S Clear · F Focus':'Click Select · G/R/S + Number · Alt+Z X-Ray · F Focus'}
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
