'use client';

import React from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import type { CommentNodeData } from './types';

export function CommentNode({ id, data, selected }: NodeProps) {
  const commentData = data as CommentNodeData;

  return (
    <div
      className={`w-full h-full min-w-[260px] min-h-[150px] rounded-xl border bg-cyan-400/10 backdrop-blur-[2px] flex flex-col overflow-hidden ${
        selected ? 'border-cyan-300/80' : 'border-white/25'
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={140}
        lineStyle={{ borderColor: '#38bdf8' }}
        handleStyle={{ background: '#38bdf8', width: 8, height: 8 }}
      />
      <div className="px-3 py-1.5 bg-white/12 border-b border-white/15">
        <input
          type="text"
          value={commentData.title ?? 'Comment'}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => commentData.onTitleChange?.(id, e.target.value)}
          className="nodrag w-full bg-transparent text-xs font-bold text-cyan-100 focus:outline-none"
        />
      </div>
    </div>
  );
}
