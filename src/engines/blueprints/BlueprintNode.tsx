'use client';

import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { playPinHover } from '@/lib/audio';
import { useGameStore } from '@/store/useGameStore';
import { PIN_COLORS, type BlueprintNodeData, type NodeCategory, type PinDef } from './types';

const HEADER_STYLES: Record<NodeCategory, string> = {
  event: 'from-red-700/95 via-red-600/90 to-red-800/95 border-red-400/40',
  function: 'from-blue-700/95 via-blue-600/90 to-blue-800/95 border-blue-400/40',
  flow: 'from-slate-600/95 via-slate-700/90 to-slate-800/95 border-slate-400/35',
  pure: 'from-emerald-700/95 via-emerald-600/90 to-emerald-800/95 border-emerald-400/40',
};

function PinGlyph({ type }: { type: PinDef['type'] }) {
  const color = PIN_COLORS[type];
  if (type === 'exec') {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" className="kc-pin shrink-0 pointer-events-none">
        <polygon
          points="2,2 8,2 13,7 8,12 2,12"
          fill="rgba(255,255,255,0.95)"
          stroke="#ffffff"
          strokeWidth="1.2"
        />
      </svg>
    );
  }
  return (
    <span
      className="kc-pin w-3 h-3 rounded-full shrink-0 border border-white/80 pointer-events-none"
      style={{ backgroundColor: color }}
    />
  );
}

export function BlueprintNode({ id, data, selected }: NodeProps) {
  const nodeData = data as BlueprintNodeData;
  const maxRows = Math.max(nodeData.inputs.length, nodeData.outputs.length);

  return (
    <div
      className={`kc-node relative min-w-[215px] rounded-xl bg-[#161c29] border transition-shadow ${
        nodeData.isExecuting
          ? 'border-emerald-300 shadow-[0_0_26px_rgba(52,211,153,0.75)] ring-2 ring-emerald-400/70'
          : selected
          ? 'border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.45)]'
          : 'border-white/20 shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
      }`}
    >
      {/* Glossy UE5 Color-Coded Header */}
      <div
        className={`shadow-[inset_0_1px_0_#ffffff66,inset_0_8px_12px_#ffffff14] rounded-t-[11px] px-3 py-2 bg-gradient-to-r ${HEADER_STYLES[nodeData.category]} border-b flex items-center justify-between gap-2`}
      >
        <span className="text-[13px] font-bold text-white tracking-tight drop-shadow-sm">
          <button type="button" className="nodrag mr-2 text-base" title="Toggle breakpoint" aria-pressed={!!nodeData.breakpoint} style={{color:nodeData.breakpoint?'#ff475e':'#c4d4e6'}} onClick={()=>nodeData.toggleBreak?.()}>{nodeData.breakpoint?'●':'○'}</button>{nodeData.title}
        </span>
        <span className="text-[9px] uppercase tracking-wider font-mono text-white/75">
          {nodeData.category}
        </span>
      </div>

      {/* Pin Rows */}
      <div className="px-2.5 py-2 space-y-2">
        {Array.from({ length: maxRows }).map((_, idx) => {
          const inPin = nodeData.inputs[idx];
          const outPin = nodeData.outputs[idx];
          return (
            <div key={idx} className="flex items-center justify-between gap-4 min-h-[22px]">
              {/* Left Input Pin */}
              <div className="relative flex items-center gap-1.5">
                {inPin && (
                  <>
                    <Handle
                      onMouseEnter={() => playPinHover(useGameStore.getState().soundEnabled)}
                      title={inPin.label + " · " + inPin.type}
                      type="target"
                      position={Position.Left}
                      data-guide={"pin-"+id+inPin.id} id={inPin.id}
                      style={{
                        left: -10,
                        width: 24,
                        height: 24,
                        background: 'transparent',
                        border: 'none',
                        zIndex: 20,
                        cursor: 'crosshair',
                      }}
                    />
                    <PinGlyph type={inPin.type} />
                    {inPin.label && (
                      <span className="text-xs font-medium text-slate-200">
                        {inPin.label} <small className="rounded bg-black/40 px-1 uppercase">{inPin.type}</small>
                      </span>
                    )}
                    {inPin.fieldKey && (inPin.type === 'string'||inPin.type==='vector') && (
                      <input
                        type="text"
                        data-guide={"field-"+id+inPin.fieldKey} value={String(nodeData.values[inPin.fieldKey] ?? '')}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          nodeData.onValueChange?.(id, inPin.fieldKey!, e.target.value)
                        }
                        className="nodrag ml-1 w-24 px-1.5 py-0.5 rounded bg-black/50 border border-pink-400/40 text-[10px] font-mono text-pink-100 focus:outline-none focus:border-pink-300"
                      />
                    )}
                    {inPin.fieldKey && inPin.type === 'float' && (
                      <input
                        type="number"
                        step="0.1"
                        data-guide={"field-"+id+inPin.fieldKey} value={Number(nodeData.values[inPin.fieldKey] ?? 0)}
                        onKeyDown={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          nodeData.onValueChange?.(id, inPin.fieldKey!, Number(e.target.value))
                        }
                        className="nodrag ml-1 w-14 px-1.5 py-0.5 rounded bg-black/50 border border-emerald-400/40 text-[10px] font-mono text-emerald-100 focus:outline-none"
                      />
                    )}
                    {inPin.fieldKey && inPin.type === 'bool' && (
                      <input
                        type="checkbox"
                        data-guide={"field-"+id+inPin.fieldKey} checked={Boolean(nodeData.values[inPin.fieldKey])}
                        onChange={(e) =>
                          nodeData.onValueChange?.(id, inPin.fieldKey!, e.target.checked)
                        }
                        className="nodrag ml-1 accent-red-500 cursor-pointer"
                      />
                    )}
                  </>
                )}
              </div>

              {/* Right Output Pin */}
              <div className="relative flex items-center gap-1.5 ml-auto">
                {outPin && (
                  <>
                    {outPin.fieldKey && outPin.type === 'bool' && (
                      <input
                        type="checkbox"
                        data-guide={"field-"+id+outPin.fieldKey} checked={Boolean(nodeData.values[outPin.fieldKey])}
                        onChange={(e) =>
                          nodeData.onValueChange?.(id, outPin.fieldKey!, e.target.checked)
                        }
                        className="nodrag mr-1 accent-red-500 cursor-pointer"
                      />
                    )}
                    {outPin.label && (
                      <span className="text-xs font-medium text-slate-200">
                        {outPin.label} <small className="rounded bg-black/40 px-1 uppercase">{outPin.type}</small>
                      </span>
                    )}
                    <PinGlyph type={outPin.type} />
                    <Handle
                      onMouseEnter={() => playPinHover(useGameStore.getState().soundEnabled)}
                      title={outPin.label + " · " + outPin.type}
                      type="source"
                      position={Position.Right}
                      data-guide={"pin-"+id+outPin.id} id={outPin.id}
                      style={{
                        right: -10,
                        width: 24,
                        height: 24,
                        background: 'transparent',
                        border: 'none',
                        zIndex: 20,
                        cursor: 'crosshair',
                      }}
                    />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
