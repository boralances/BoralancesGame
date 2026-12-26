'use client';

import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import type { Goal } from '@/data/lessons/assist';

export function GoalList({ goals, id }: { goals: Goal[]; id: string }) {
  return (
    <ul id={id} aria-label="Goals for this step" className="goal-list">
      {goals.map((g) => (
        <li key={g.label} data-done={g.done}>
          {g.done ? <CheckCircle2 size={15} aria-hidden /> : <Circle size={15} aria-hidden />}
          <span>{g.label}<span className="sr-only">{g.done ? ', done' : ', not done yet'}</span></span>
        </li>
      ))}
    </ul>
  );
}
