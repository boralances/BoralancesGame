'use client';

import {useEffect} from 'react';
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {ContactShadows} from '@react-three/drei';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Edges, Grid, Line, OrbitControls, TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import type {
  AxisLock,
  BlenderMesh,
  BlenderMode,
  CameraPreset,
  FaceNormalTuple,
  ModalTransformState,
  ShadingMode,
} from './types';
import { snapPosition, snapScale, type GuideSnap } from './guideSnap';
import { advancePlayhead, isAnimated, placeBody, poseAt, type Body } from './animation';
import { decodeGeometry } from './importedGeometry';
import { shadeReference } from './referenceModel';
import { VIEWPORT_OVERLAY, type CaptureFn } from './snapshot';
import { StudioEnvironment } from './StudioEnvironment';
import { useGameStore } from '@/store/useGameStore';
import { playGizmoGrab, playGridSnap } from '@/lib/audio';

export type HandleTool = 'grab' | 'scale' | 'rotate';
export type ViewRequest = { action:'selection' | 'all' | 'preset' };
export type LightingPreset = 'studio' | 'clay' | 'neon';

/** The presets were balanced without reflections, so these stay low. Solid and wireframe get none. */
const REFLECTIONS: Record<LightingPreset, number> = { studio: 0.4, clay: 0.3, neon: 0.25 };

/** Plain blending fades highlights with the surface. Here reflections stay bright, as on real glass. */
const keepReflections: THREE.Material['onBeforeCompile'] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `diffuseColor.a = clamp(diffuseColor.a + max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)), 0.0, 1.0);
    #include <opaque_fragment>`
  );
};

interface BlenderViewportProps {
  /** Finds the guide part a dragged object is pulled onto. Left out when guide snapping is off. */
  snapTarget?: (mesh: BlenderMesh) => BlenderMesh | undefined;
  guideCue: GuideSnap['cue'];
  onGuideCue: (cue: GuideSnap['cue']) => void;
  reducedMotion: boolean;
  /** The opened reference model, or null. */
  reference: THREE.Group | null;
  tool: HandleTool | null;
  playing: boolean;
  /** Playhead during playback, between whole frames too. React state only learns it when playback stops. */
  clockRef: React.RefObject<number>;
  onPlayFrame: (frame: number) => void;
  snap: boolean;
  request: ViewRequest;
  onTransform: (next:BlenderMesh, action:string)=>void;
  modelRef: React.RefObject<THREE.Group | null>;
  captureRef: React.RefObject<CaptureFn | null>;
  showGrid: boolean;
  xray?: boolean;
  lightingPreset?: LightingPreset;
  meshes: BlenderMesh[];
  selectedIds?:string[];guide?:BlenderMesh[];selectedMeshId: string | null;
  shading: ShadingMode;
  mode: BlenderMode;
  selectedFaceNormal: FaceNormalTuple;
  cameraPreset: CameraPreset;
  modalTransform: ModalTransformState | null;
  onSelectMesh: (id: string,shift?:boolean) => void;
  onSelectFace: (normal: FaceNormalTuple) => void;
  onViewportClick: () => void;
}

const CAMERA_TARGETS: Record<CameraPreset, [number, number, number]> = {
  perspective: [4.8, 3.8, 4.8],
  front: [0, 0.5, 6.6],
  right: [6.6, 0.5, 0],
  top: [0, 7.2, 0.01],
};

const VIEW_CHANGE_SECONDS = 0.24;

interface CameraMove {
  elapsed: number;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
  from: THREE.Spherical;
  to: THREE.Spherical;
}

const scratchOffset = new THREE.Vector3();
const scratchSpherical = new THREE.Spherical();

/** Travels around the target instead of through it. `t` is 0 to 1. */
function placeCamera(camera: THREE.Camera, target: THREE.Vector3, move: CameraMove, t: number) {
  const { lerp } = THREE.MathUtils;
  target.lerpVectors(move.fromTarget, move.toTarget, t);
  scratchSpherical.set(
    lerp(move.from.radius, move.to.radius, t),
    lerp(move.from.phi, move.to.phi, t),
    lerp(move.from.theta, move.to.theta, t)
  );
  camera.position.copy(target).add(scratchOffset.setFromSpherical(scratchSpherical));
}

function CameraRig({preset,request,modelRef,selected,transforming,gizmoDragging,reducedMotion}: {
  preset:CameraPreset;
  request:ViewRequest;
  modelRef:BlenderViewportProps['modelRef'];
  selected:React.RefObject<THREE.Group|null>;
  transforming:boolean;
  gizmoDragging:boolean;
  reducedMotion:boolean;
}) {
  const orbit=useRef<React.ElementRef<typeof OrbitControls>>(null);
  const {camera}=useThree();
  const move=useRef<CameraMove|null>(null);
  const placed=useRef(false);
  const instant=useRef(reducedMotion);
  instant.current=reducedMotion;
  const cancelMove=useCallback(()=>{ move.current=null; },[]);
  React.useLayoutEffect(()=>{
    const controls=orbit.current;
    if(!controls || !(camera instanceof THREE.PerspectiveCamera)) return;
    const target=request.action==='selection' ? selected.current : modelRef.current;
    const bounds=target && new THREE.Box3().setFromObject(target);
    const sphere=bounds && !bounds.isEmpty() ? bounds.getBoundingSphere(new THREE.Sphere()) : null;
    const center=sphere?.center ?? new THREE.Vector3(0,0.5,0);
    const direction=request.action==='preset'
      ? new THREE.Vector3(...CAMERA_TARGETS[preset]).sub(new THREE.Vector3(0,0.5,0))
      : camera.position.clone().sub(controls.target);
    const fov=THREE.MathUtils.degToRad(camera.fov/2);
    const halfAngle=Math.min(fov,Math.atan(Math.tan(fov)*camera.aspect));
    const distance=sphere ? Math.max(0.45,1.22*sphere.radius/Math.sin(halfAngle)) : 7;
    // One undamped update drops the leftover spin of an earlier drag, which would bend the path.
    controls.enableDamping=false;
    controls.update();
    controls.enableDamping=true;
    const next:CameraMove={
      elapsed:0,
      fromTarget:controls.target.clone(),
      toTarget:center,
      from:new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),
      to:new THREE.Spherical().setFromVector3(direction.normalize().multiplyScalar(distance)).makeSafe(),
    };
    // Turn the short way round.
    const turn=next.to.theta-next.from.theta;
    next.to.theta-=Math.round(turn/(2*Math.PI))*2*Math.PI;
    const furthest=Math.max(distance,next.from.radius);
    camera.far=Math.max(1000,furthest*5);
    camera.near=Math.min(0.1,Math.min(distance,next.from.radius)/100);
    camera.updateProjectionMatrix();
    if(placed.current&&!instant.current){
      move.current=next;
      return;
    }
    placed.current=true;
    move.current=null;
    placeCamera(camera,controls.target,next,1);
    controls.update();
  },[camera,preset,request,modelRef,selected]);

  useFrame((_,delta)=>{
    const active=move.current,controls=orbit.current;
    if(!active||!controls) return;
    if(gizmoDragging){ move.current=null; return; }
    // G, R or S right after a view key needs the final view at once.
    active.elapsed=transforming||instant.current?VIEW_CHANGE_SECONDS:active.elapsed+Math.min(delta,0.05);
    const t=Math.min(1,active.elapsed/VIEW_CHANGE_SECONDS);
    placeCamera(camera,controls.target,active,1-(1-t)**3);
    controls.update();
    if(t===1) move.current=null;
  });

  return <OrbitControls ref={orbit} makeDefault enabled={!transforming&&!gizmoDragging} onStart={cancelMove} enableDamping dampingFactor={0.12} minDistance={0.15}/>;
}

/** Draws an opened model. It has no `owner`, so exports skip it and clicks go through it. */
function Reference({object,shading}:{object:THREE.Group;shading:ShadingMode}) {
  useEffect(()=>shadeReference(object,shading),[object,shading]);
  return <primitive object={object} dispose={null}/>;
}

/** Moves keyed objects without React, then hands them back to it when playback stops. */
function Playback({ playing, clockRef, onPlayFrame, meshes, modelRef }: Pick<BlenderViewportProps, 'playing' | 'clockRef' | 'onPlayFrame' | 'meshes' | 'modelRef'>) {
  const place = useCallback(
    (frame: number | null) => {
      const animated = new Map(
        meshes.filter(isAnimated).map((mesh) => [mesh.id, { mesh, pose: frame === null ? mesh : poseAt(mesh.keyframes!, frame) }])
      );
      modelRef.current?.children.forEach((group) => {
        const entry = animated.get(group.userData.owner);
        if (entry) placeBody(group, group.userData.body as Body, entry.pose, entry.mesh.arrayOffset ?? ARRAY_OFFSET);
      });
    },
    [meshes, modelRef]
  );
  // React skips props that did not change, so it would leave objects at the last played pose.
  React.useLayoutEffect(() => {
    if (!playing) place(null);
  }, [playing, place]);
  useFrame((_, delta) => {
    if (!playing) return;
    // A hidden tab stops the frames; do not jump ahead when it comes back.
    clockRef.current = advancePlayhead(clockRef.current, Math.min(delta, 0.25));
    place(clockRef.current);
    onPlayFrame(clockRef.current);
  });
  return null;
}

/** Drawing and copying happen in one task, so the canvas does not need preserveDrawingBuffer. */
function CaptureBridge({ captureRef }: { captureRef: BlenderViewportProps['captureRef'] }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    captureRef.current = () => {
      const { gl, scene, camera } = get();
      if (gl.getContext().isContextLost()) return null;
      const hidden: THREE.Object3D[] = [];
      scene.traverse((object) => {
        const isOverlay = object.userData.viewportOverlay || 'isTransformControls' in object;
        if (isOverlay && object.visible) hidden.push(object);
      });
      const copy = document.createElement('canvas');
      copy.width = gl.domElement.width;
      copy.height = gl.domElement.height;
      const context = copy.getContext('2d');
      if (!context || !copy.width || !copy.height) return null;
      hidden.forEach((object) => { object.visible = false; });
      try {
        gl.render(scene, camera);
        context.drawImage(gl.domElement, 0, 0);
      } finally {
        hidden.forEach((object) => { object.visible = true; });
        gl.render(scene, camera);
      }
      return copy;
    };
    return () => { captureRef.current = null; };
  }, [captureRef, get]);
  return null;
}

function snapToCardinalNormal(n: THREE.Vector3): FaceNormalTuple {
  const ax = Math.abs(n.x);
  const ay = Math.abs(n.y);
  const az = Math.abs(n.z);
  if (ay >= ax && ay >= az) return [0, n.y >= 0 ? 1 : -1, 0];
  if (ax >= ay && ax >= az) return [n.x >= 0 ? 1 : -1, 0, 0];
  return [0, 0, n.z >= 0 ? 1 : -1];
}

function getPlaneRotationForNormal(normal: FaceNormalTuple): [number, number, number] {
  const [nx, ny, nz] = normal;
  if (ny === 1) return [-Math.PI / 2, 0, 0];
  if (ny === -1) return [Math.PI / 2, 0, 0];
  if (nx === 1) return [0, Math.PI / 2, 0];
  if (nx === -1) return [0, -Math.PI / 2, 0];
  if (nz === -1) return [0, Math.PI, 0];
  return [0, 0, 0];
}

const ARRAY_OFFSET: [number, number, number] = [1.35, 0, 0];
/** Outlining every edge of a detailed model would cost more than drawing it. */
const MAX_OUTLINED_TRIANGLES = 8000;
const ignoreClicks = () => {};

/** Box outline for a detailed imported model. */
function BoxOutline({ geometry }: { geometry: THREE.BufferGeometry }) {
  const { size, center } = useMemo(() => {
    const box = geometry.boundingBox ?? new THREE.Box3();
    return { size: box.getSize(new THREE.Vector3()).toArray(), center: box.getCenter(new THREE.Vector3()) };
  }, [geometry]);
  return (
    <mesh userData={VIEWPORT_OVERLAY} position={center} raycast={ignoreClicks}>
      <boxGeometry args={size} />
      <meshBasicMaterial visible={false} />
      <Edges color="#ff8c24" lineWidth={1.65} scale={1.01} />
    </mesh>
  );
}

export function Rounded({sub}:{sub:boolean}) {
 const geo=useMemo(()=>new RoundedBoxGeometry(1,1,1,sub?6:2,sub?.16:.06),[sub]);
 useEffect(()=>()=>geo.dispose(),[geo]);
 return <primitive object={geo} attach="geometry"/>;
}
export function renderGeometry(type: BlenderMesh['type'],sub=false) {
  switch (type) {
    case 'sphere':
      return <sphereGeometry args={[0.58, 48, 32]} />;
    case 'cylinder':
      return <cylinderGeometry args={[0.5, 0.5, 1, sub?64:24]} />;
    case 'torus':
      return <torusGeometry args={[0.5, 0.2, 24, 64]} />;
    case 'cone':
      return <coneGeometry args={[0.55, 1.1, sub?64:24]} />;
    case 'plane':
      return <boxGeometry args={[1.4, 0.04, 1.4]} />;
    case 'icosphere':
      return <icosahedronGeometry args={[0.6, sub?3:1]} />;
    case 'capsule':
      return <capsuleGeometry args={[0.38, 0.55, 8, 20]} />;
    case 'cube':
    default:
      return <boxGeometry args={[1, 1, 1]} />;
  }
}

function MeshNode({
  objectRef,
  mesh,
  isSelected,
  shading,
  xray,
  mode,
  selectedFaceNormal,
  liveExtrudeDepth,
  liveInsetAmount,
  onSelectMesh,
  onSelectFace,
}: {
  objectRef?: (node: THREE.Group | null) => void;
  mesh: BlenderMesh;
  isSelected: boolean;
  shading: ShadingMode;
  xray: boolean;
  mode: BlenderMode;
  selectedFaceNormal: FaceNormalTuple;
  liveExtrudeDepth: number | null;
  liveInsetAmount: number | null;
  onSelectMesh: (id: string,shift?:boolean) => void;
  onSelectFace: (normal: FaceNormalTuple) => void;
}) {
  const shape = useMemo(() => (mesh.geometry ? decodeGeometry(mesh.geometry) : null), [mesh.geometry]);
  useEffect(() => () => shape?.dispose(), [shape]);
  const outlined = !mesh.geometry || mesh.geometry.triangles <= MAX_OUTLINED_TRIANGLES;
  const isEditSelected = isSelected && mode === 'edit' && !shape;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!isSelected||mode==='object') {
      onSelectMesh(mesh.id,e.shiftKey);
      return;
    }
    if (mode === 'edit' && e.face?.normal) {
      const snapped = snapToCardinalNormal(e.face.normal);
      onSelectFace(snapped);
    }
  };

  // Compute accumulated extrusion depth along each face normal so extrusions stack cleanly
  const extrusionOffsets = useMemo(() => {
    const map = new Map<string, number>();
    return mesh.extrusions.map((ext) => {
      const key = ext.normal.join(',');
      const prior = map.get(key) ?? 0;
      map.set(key, prior + ext.depth);
      return { ext, prior };
    });
  }, [mesh.extrusions]);

  const selectedFacePriorDepth = useMemo(() => {
    const key = selectedFaceNormal.join(',');
    return mesh.extrusions
      .filter((e) => e.normal.join(',') === key)
      .reduce((acc, e) => acc + e.depth, 0);
  }, [mesh.extrusions, selectedFaceNormal]);

  const materialProps = useMemo(() => {
    const flatShading =
      mesh.shadeSmooth !== undefined
        ? !mesh.shadeSmooth
        : mesh.type === 'icosphere';
    const xrayProps = xray
      ? { transparent: true, opacity: 0.46, depthWrite: false }
      : { transparent: false, opacity: 1, depthWrite: true };

    if (shading === 'wireframe') {
      return {
        color: isSelected ? '#ff9900' : '#94a3b8',
        wireframe: true,
        roughness: 0.5,
        metalness: 0.1,
        flatShading,
        ...xrayProps,
      };
    }
    if (shading === 'material') {
      return {
        color: mesh.color === '#94a3b8' ? '#38bdf8' : mesh.color,
        wireframe: false,
        roughness: mesh.roughness ?? 0.22,
        metalness: mesh.metalness ?? 0.3,
        flatShading,
        ...xrayProps,
      };
    }
    return {
      color: isSelected ? '#cbd5e1' : '#7b8799',
      wireframe: false,
      roughness: mesh.roughness ?? 0.58,
      metalness: mesh.metalness ?? 0.08,
      flatShading,
      ...xrayProps,
    };
  }, [shading, isSelected, mesh.color, mesh.roughness, mesh.metalness, mesh.shadeSmooth, mesh.type, xray]);

  const isGlass = mesh.finish === 'Glass';
  const finishProps = isGlass
    ? { transparent: true, opacity: 0.4, depthWrite: false, ...(shading === 'material' ? { onBeforeCompile: keepReflections } : {}) }
    : mesh.finish === 'Emissive Neon'
    ? { emissive: mesh.color, emissiveIntensity: 1.6 }
    : {};
  // A new key swaps the material, because a changed onBeforeCompile alone does not recompile it.
  const ownColors = Boolean(mesh.geometry?.colored) && shading === 'material';
  const materialKey = (isGlass && shading === 'material' ? 'glass' : 'standard') + (ownColors ? '-colors' : '');

  const renderExtrusionBox = (
    normal: FaceNormalTuple,
    prior: number,
    depth: number,
    key: string,
    isPreview = false
  ) => {
    const safeDepth = Math.max(0.05, depth);
    const [nx, ny, nz] = normal;
    const centerDist = 0.5 + prior + safeDepth / 2;
    const pos: [number, number, number] = [
      nx * centerDist,
      ny * centerDist,
      nz * centerDist,
    ];
    const dims: [number, number, number] = [
      nx !== 0 ? safeDepth : 0.96,
      ny !== 0 ? safeDepth : 0.96,
      nz !== 0 ? safeDepth : 0.96,
    ];
    return (
      <mesh key={key} onClick={handleClick} position={pos} castShadow receiveShadow>
        <boxGeometry args={dims} />
        <meshStandardMaterial
          key={isPreview ? 'preview' : materialKey}
          {...materialProps}
          {...(isPreview ? { color: '#fb923c', opacity: 0.85, transparent: true } : finishProps)}
        />
        {isEditSelected && <Edges userData={VIEWPORT_OVERLAY} color="#ff9900" scale={1.005} />}
      </mesh>
    );
  };

  if (mesh.hidden) return null;

  const highlightDist =
    0.506 + selectedFacePriorDepth + (liveExtrudeDepth ? Math.max(0.05, liveExtrudeDepth) : 0);

  const renderInsetPlate = (normal: FaceNormalTuple, amount: number, key: string, isPreview = false) => {
    const size = Math.max(0.18, Math.min(0.92, 0.96 * (1 - amount)));
    const dist = 0.504 + selectedFacePriorDepth;
    return (
      <mesh
        key={key}
        position={[normal[0] * dist, normal[1] * dist, normal[2] * dist]}
        rotation={getPlaneRotationForNormal(normal)}
      >
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial
          color={isPreview ? '#38bdf8' : '#fb923c'}
          transparent
          opacity={isPreview ? 0.55 : 0.3}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
        <Edges color={isPreview ? '#38bdf8' : '#fb923c'} scale={1.01} />
      </mesh>
    );
  };

  const arrayCount = Math.max(1, Math.min(6, mesh.arrayCount ?? 1));
  const arrayOffset = mesh.arrayOffset ?? ARRAY_OFFSET;

  const renderCoreBody = (isModifierCopy = false) => (
    <>
      <mesh userData={{owner:mesh.id}} castShadow receiveShadow onClick={isModifierCopy ? undefined : handleClick} {...(shape ? { geometry: shape } : {})}>
        {shape ? null : mesh.type==="cube"&&(mesh.bevel||mesh.subdivide)?<Rounded sub={!!mesh.subdivide}/>:renderGeometry(mesh.type,mesh.subdivide)}
        <meshStandardMaterial key={materialKey} {...materialProps} {...finishProps} {...(shape ? { side: THREE.DoubleSide, vertexColors: ownColors } : {})} />
        {!isModifierCopy && isSelected && shading !== 'wireframe' && shape && !outlined && <BoxOutline geometry={shape} />}
        {!isModifierCopy && isSelected && shading !== 'wireframe' && outlined && (
          <Edges
            userData={VIEWPORT_OVERLAY}
            color={isEditSelected ? '#ff9900' : '#ff8c24'}
            lineWidth={1.65} scale={1.01}
            threshold={shape ? 30 : 15}
          />
        )}
        {mesh.wireOverlay && shading !== 'wireframe' && shape && (
          <mesh geometry={shape} raycast={ignoreClicks}>
            <meshBasicMaterial color="#38bdf8" wireframe transparent opacity={0.5} />
          </mesh>
        )}
        {mesh.wireOverlay && shading !== 'wireframe' && !shape && (
          <Edges color="#38bdf8" scale={1.004} threshold={1} />
        )}
      </mesh>
      {extrusionOffsets.map(({ ext, prior }) =>
        renderExtrusionBox(ext.normal, prior, ext.depth, ext.id, false)
      )}
    </>
  );

  return (
    <>
      <group userData={{owner:mesh.id,body:'object'}}
        ref={objectRef}
        name={mesh.name}
        position={mesh.position}
        rotation={mesh.rotation}
        scale={mesh.scale}
      >
        {renderCoreBody(false)}

        {/* Confirmed Face Insets */}
        {(mesh.insets ?? []).map((ins) =>
          renderInsetPlate(ins.normal, ins.amount, ins.id, false)
        )}

        {/* Live Preview Inset while pressing I */}
        {isEditSelected && liveInsetAmount !== null && liveInsetAmount > 0.02 && (
          renderInsetPlate(selectedFaceNormal, liveInsetAmount, 'inset-preview', true)
        )}

        {/* Live Preview Extrusion while pressing E */}
        {isEditSelected && liveExtrudeDepth !== null && liveExtrudeDepth > 0.02 && (
          renderExtrusionBox(
            selectedFaceNormal,
            selectedFacePriorDepth,
            liveExtrudeDepth,
            'extrude-preview',
            true
          )
        )}

        {/* Highlighted Face Plane in Edit Mode */}
        {isEditSelected && (
          <mesh
            userData={VIEWPORT_OVERLAY}
            position={[
              selectedFaceNormal[0] * highlightDist,
              selectedFaceNormal[1] * highlightDist,
              selectedFaceNormal[2] * highlightDist,
            ]}
            rotation={getPlaneRotationForNormal(selectedFaceNormal)}
          >
            <planeGeometry args={[0.96, 0.96]} />
            <meshBasicMaterial
              color="#ff9900"
              transparent
              opacity={0.42}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* Live Array Modifier Copies */}
      {arrayCount > 1 &&
        Array.from({ length: arrayCount - 1 }, (_, i) => (
          <group
            userData={{owner:mesh.id,body:i+1}} visible={!mesh.hidden} key={`${mesh.id}-arr-${i + 1}`}
            position={[
              mesh.position[0] + arrayOffset[0] * (i + 1),
              mesh.position[1] + arrayOffset[1] * (i + 1),
              mesh.position[2] + arrayOffset[2] * (i + 1),
            ]}
            rotation={mesh.rotation}
            scale={mesh.scale}
          >
            {renderCoreBody(true)}
          </group>
        ))}

      {[mesh.mirrorY,mesh.mirrorZ].map((enabled,i)=>enabled&&<group userData={{owner:mesh.id,body:'mirrored'}} visible={!mesh.hidden} key={i} scale={i?[1,-1,1]:[1,1,-1]}><group position={mesh.position} rotation={mesh.rotation} scale={mesh.scale}>{renderCoreBody(true)}</group></group>)}
      {mesh.mirrorX && (
        <group
          userData={{owner:mesh.id,body:'mirrorX'}} visible={!mesh.hidden} key={`${mesh.id}-mirror-x`}
          position={[-mesh.position[0], mesh.position[1], mesh.position[2]]}
          rotation={[mesh.rotation[0], -mesh.rotation[1], -mesh.rotation[2]]}
          scale={[-mesh.scale[0], mesh.scale[1], mesh.scale[2]]}
        >
          {renderCoreBody(true)}
        </group>
      )}
    </>
  );
}

function AxisGuideline({
  origin,
  axisLock,
  extrudeNormal,
}: {
  origin: [number, number, number];
  axisLock: AxisLock;
  extrudeNormal?: FaceNormalTuple | null;
}) {
  if (extrudeNormal) {
    const [nx, ny, nz] = extrudeNormal;
    const start: [number, number, number] = [
      origin[0] - nx * 8,
      origin[1] - ny * 8,
      origin[2] - nz * 8,
    ];
    const end: [number, number, number] = [
      origin[0] + nx * 8,
      origin[1] + ny * 8,
      origin[2] + nz * 8,
    ];
    return <Line points={[start, end]} color="#22d3ee" lineWidth={2.5} />;
  }

  if (!axisLock) return null;

  // Blender Z-up mapping: x -> Red X, y -> Green Z (Three), z -> Blue Y (Three)
  const dir: [number, number, number] =
    axisLock === 'x' ? [1, 0, 0] : axisLock === 'y' ? [0, 0, 1] : [0, 1, 0];
  const color =
    axisLock === 'x' ? '#ef4444' : axisLock === 'y' ? '#22c55e' : '#3b82f6';

  const start: [number, number, number] = [
    origin[0] - dir[0] * 14,
    origin[1] - dir[1] * 14,
    origin[2] - dir[2] * 14,
  ];
  const end: [number, number, number] = [
    origin[0] + dir[0] * 14,
    origin[1] + dir[1] * 14,
    origin[2] + dir[2] * 14,
  ];

  return <Line points={[start, end]} color={color} lineWidth={2.5} />;
}

export function BlenderViewport({
  tool, snap, request, onTransform,
  playing, clockRef, onPlayFrame,
  snapTarget, guideCue, onGuideCue,
  reducedMotion, reference,
  modelRef,
  captureRef,
  showGrid,
  xray = false,
  lightingPreset = 'studio',
  meshes,
  selectedIds,guide,selectedMeshId,
  shading,
  mode,
  selectedFaceNormal,
  cameraPreset,
  modalTransform,
  onSelectMesh,
  onSelectFace,
  onViewportClick,
}: BlenderViewportProps) {
  const selected = useRef<THREE.Group>(null);
  const [selectedObj, setSelectedObj] = useState<THREE.Group | null>(null);
  const [gizmoDragging, setGizmoDragging] = useState(false);

  // Playback removes the handles, so a drag in progress never sees its mouse-up.
  useEffect(() => {
    if (playing) setGizmoDragging(false);
  }, [playing]);

  const setSelectedRef = useCallback((node: THREE.Group | null) => {
    selected.current = node;
    setSelectedObj(node);
  }, []);

  const selectedMesh = meshes.find((m) => m.id === selectedMeshId) ?? null;

  /** The gizmo rewrites the object from its start pose on every move, so correcting it here is safe. */
  const pullToGuide = (axis: string | null) => {
    const object = selected.current;
    if (!object || !selectedMesh || !snapTarget || !axis || tool === 'rotate') return;
    const target = snapTarget({ ...selectedMesh, position: object.position.toArray() });
    if (!target) {
      onGuideCue(null);
      return;
    }
    const axes = [0, 1, 2].filter((i) => axis.includes('XYZ'[i]));
    // With grid steps on, reach half a step so the guide is never between two stops.
    const result =
      tool === 'grab'
        ? snapPosition(object.position.toArray(), target, axes, snap ? 0.125 : undefined)
        : snapScale(object.scale.toArray(), target, axes, axis.includes('XYZ'));
    if (tool === 'grab') object.position.fromArray(result.value);
    else object.scale.fromArray(result.value);
    onGuideCue(result.cue);
  };

  return (
    <Canvas
      shadows
      camera={{ position: [4.8, 3.8, 4.8], fov: 45 }}
      onPointerMissed={onViewportClick}
      className="w-full h-full"
    >
      <color
        attach="background"
        args={[lightingPreset === 'clay' ? '#1c202a' : lightingPreset === 'neon' ? '#0b0e1a' : '#141822']}
      />

      <StudioEnvironment intensity={shading === 'material' ? REFLECTIONS[lightingPreset] : 0} />
      <hemisphereLight
        args={
          lightingPreset === 'clay'
            ? ['#f1f5f9', '#334155', 1.15]
            : lightingPreset === 'neon'
            ? ['#a855f7', '#0f172a', 0.8]
            : ['#cbd5e1', '#1e293b', 0.9]
        }
      />
      <directionalLight
        position={[6, 10, 6]}
        intensity={lightingPreset === 'clay' ? 2.4 : lightingPreset === 'neon' ? 2.0 : 2.1}
        color={lightingPreset === 'clay' ? '#ffffff' : lightingPreset === 'neon' ? '#38bdf8' : '#fff1db'}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight
        position={[-6, 4, -5]}
        intensity={lightingPreset === 'neon' ? 2.8 : 2.4}
        color={lightingPreset === 'clay' ? '#cbd5e1' : lightingPreset === 'neon' ? '#ec4899' : '#93c5fd'}
      />

      <directionalLight
        position={[-4, 2, 5]}
        intensity={lightingPreset === 'neon' ? 1.1 : 0.7}
        color={lightingPreset === 'neon' ? '#22d3ee' : '#dbeafe'}
      />
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,-0.003,0]} receiveShadow>
        <planeGeometry args={[60,60]}/>
        <shadowMaterial transparent opacity={0.34} depthWrite={false}/>
      </mesh>
      {/* Blender Infinite Floor Grid */}
      {showGrid && <Grid
        infiniteGrid
        cellSize={1}
        cellThickness={0.6}
        cellColor="#2a3347"
        sectionSize={5}
        sectionThickness={1.2}
        sectionColor="#3b4863"
        fadeDistance={26}
        fadeStrength={1.2}
      />}

      {/* World Axes (Blender Z-Up: Red X, Green Y, Subtle Blue Z) */}
      <Line points={[[-20, 0.005, 0], [20, 0.005, 0]]} color="#dc2626" lineWidth={1.5} />
      <Line points={[[0, 0.005, -20], [0, 0.005, 20]]} color="#16a34a" lineWidth={1.5} />
      <Line points={[[0, 0, 0], [0, 3.2, 0]]} color="#2563eb" lineWidth={1.2} transparent opacity={0.45} />

      <ContactShadows position={[0,-.035,0]} opacity={.38} scale={14} resolution={256} blur={2} far={5}/>
      {guide?.map(m=>{
        const snapped=guideCue?.guideId===m.id;
        return <mesh userData={VIEWPORT_OVERLAY} key={m.id} position={m.position} rotation={m.rotation} scale={m.scale} raycast={()=>{}}>
          {renderGeometry(m.type)}
          <meshBasicMaterial color={snapped?'#5ff5ca':'#62ecff'} wireframe transparent opacity={snapped?.85:.22} depthWrite={false}/>
        </mesh>;
      })}
      <group ref={modelRef}>
      {meshes.map((mesh) => (
        <MeshNode
          objectRef={mesh.id === selectedMeshId ? setSelectedRef : undefined}
          key={mesh.id}
          mesh={mesh}
          isSelected={selectedIds?.includes(mesh.id)??mesh.id === selectedMeshId}
          shading={shading}
          xray={xray}
          mode={mode}
          selectedFaceNormal={selectedFaceNormal}
          liveExtrudeDepth={
            modalTransform?.kind === 'extrude' && mesh.id === selectedMeshId
              ? modalTransform.extrudeDepth ?? 0.05
              : null
          }
          liveInsetAmount={
            modalTransform?.kind === 'inset' && mesh.id === selectedMeshId
              ? modalTransform.insetAmount ?? 0.25
              : null
          }
          onSelectMesh={onSelectMesh}
          onSelectFace={onSelectFace}
        />
      ))}
      {reference && <Reference object={reference} shading={shading} />}
      </group>
      <Playback playing={playing} clockRef={clockRef} onPlayFrame={onPlayFrame} meshes={meshes} modelRef={modelRef} />
      {/* Active Transform / Extrude Axis Guideline */}
      {selectedMesh && modalTransform && (
        <AxisGuideline
          origin={selectedMesh.position}
          axisLock={modalTransform.axisLock}
          extrudeNormal={modalTransform.kind === 'extrude' ? selectedFaceNormal : null}
        />
      )}

      <CaptureBridge captureRef={captureRef} />
      <CameraRig preset={cameraPreset} request={request} selected={selected} modelRef={modelRef} transforming={!!modalTransform} gizmoDragging={gizmoDragging} reducedMotion={reducedMotion} />
      {selectedMesh && selectedObj && !selectedMesh.hidden && !playing && tool && !modalTransform && mode==='object' && (
        <TransformControls key={selectedMesh.id}
          object={selectedObj}
          mode={tool==='grab'?'translate':tool} size={0.85}
          translationSnap={snap?0.25:null} rotationSnap={snap?Math.PI/12:null} scaleSnap={snap?0.1:null}
          onMouseDown={() => {
            playGizmoGrab(useGameStore.getState().soundEnabled);
            setGizmoDragging(true);
          }}
          onObjectChange={(e)=>pullToGuide((e?.target as {axis?:string|null}|undefined)?.axis??null)}
          onMouseUp={()=>{
            setGizmoDragging(false);
            onGuideCue(null);
            const obj=selected.current;
            if(!obj) return;
            const {x,y,z}=obj.rotation;
            const mesh:BlenderMesh={...selectedMesh,position:obj.position.toArray(),rotation:[x,y,z],
              scale:obj.scale.toArray().map(v=>Math.max(0.01,v)) as BlenderMesh['scale']};
            obj.scale.fromArray(mesh.scale);
            const field=tool==='grab'?'position':tool==='scale'?'scale':'rotation';
            const axes=[0,1,2].filter(i=>Math.abs(mesh[field][i]-selectedMesh[field][i])>1e-7);
            if(!axes.length) return;
            playGridSnap(useGameStore.getState().soundEnabled);
            const suffix=axes.length===1?['-x','-z','-y'][axes[0]]:'';
            onTransform(mesh,'transform-'+tool+suffix);
          }}
        />
      )}
    </Canvas>
  );
}
