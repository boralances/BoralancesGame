'use client';

import React from 'react';
import { NodeResizer, type NodeProps } from '@xyflow/react';
import type { CommentNodeData } from './types';

export function CommentNode({ id, data, selected }: NodeProps) {
  const commentData = data as CommentNodeData;

  return (
    <div
      className={`w-full h-full min-w-[260px] min-h-[150px] rounded-xl border bg-accent-soft flex flex-col overflow-hidden ${
        selected ? 'border-accent' : 'border-line-strong'
      }`}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={140}
        lineStyle={{ borderColor: 'var(--accent)' }}
        handleStyle={{ background: 'var(--accent)', width: 8, height: 8 }}
      />
      <div className="px-3 py-1.5 border-b border-line">
        <input
          type="text"
          value={commentData.title ?? 'Comment'}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => commentData.onTitleChange?.(id, e.target.value)}
          className="nodrag w-full bg-transparent text-xs font-bold text-ink"
        />
      </div>
    </div>
  );
}
