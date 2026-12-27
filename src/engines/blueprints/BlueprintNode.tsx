'use client';

import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { playPinHover } from '@/lib/audio';
import { useGameStore } from '@/store/useGameStore';
import { PIN_COLORS, type BlueprintNodeData, type PinDef } from './types';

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
      className="kc-node"
      data-category={nodeData.category}
      data-state={nodeData.isExecuting ? 'running' : selected ? 'selected' : undefined}
    >
      <div className="kc-node-head">
        <span className="text-[13px] font-bold">
          <button type="button" className={`nodrag mr-2 text-base ${nodeData.breakpoint ? 'text-bad' : 'text-ink-2'}`} title="Toggle breakpoint" aria-pressed={!!nodeData.breakpoint} onClick={()=>nodeData.toggleBreak?.()}>{nodeData.breakpoint?'●':'○'}</button>{nodeData.title}
        </span>
        <span className="font-mono text-[11px] text-ink-2">
          {nodeData.category}
        </span>
      </div>

      <div className="px-2.5 py-2 space-y-2">
        {Array.from({ length: maxRows }).map((_, idx) => {
          const inPin = nodeData.inputs[idx];
          const outPin = nodeData.outputs[idx];
          return (
            <div key={idx} className="flex items-center justify-between gap-4 min-h-[22px]">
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
                      <span className="text-xs font-medium text-ink">
                        {inPin.label} <small className="rounded bg-well px-1 font-mono text-ink-3">{inPin.type}</small>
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
                        className="kc-node-field nodrag ml-1 w-24"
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
                        className="kc-node-field nodrag ml-1 w-16"
                      />
                    )}
                    {inPin.fieldKey && inPin.type === 'bool' && (
                      <input
                        type="checkbox"
                        data-guide={"field-"+id+inPin.fieldKey} checked={Boolean(nodeData.values[inPin.fieldKey])}
                        onChange={(e) =>
                          nodeData.onValueChange?.(id, inPin.fieldKey!, e.target.checked)
                        }
                        className="nodrag ml-1 accent-accent cursor-pointer"
                      />
                    )}
                  </>
                )}
              </div>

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
                        className="nodrag mr-1 accent-accent cursor-pointer"
                      />
                    )}
                    {outPin.label && (
                      <span className="text-xs font-medium text-ink">
                        {outPin.label} <small className="rounded bg-well px-1 font-mono text-ink-3">{outPin.type}</small>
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
