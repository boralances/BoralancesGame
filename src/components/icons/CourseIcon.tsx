import { Box, Code2, Keyboard, Workflow } from 'lucide-react';
import type { TrackId } from '@/store/useGameStore';

const ICONS = { blender: Box, blueprints: Workflow, coding: Code2, writing: Keyboard };

/** The courses' brand colours, the same as in the lesson catalogue. Importing that here would load every lesson on every page. */
export const COURSE_COLORS: Record<TrackId, string> = {
  blender: '#fb923c',
  blueprints: '#38bdf8',
  coding: '#34d399',
  writing: '#f472b6',
};

export function CourseIcon({ track, size = 18 }: { track: TrackId; size?: number }) {
  const Icon = ICONS[track];
  return <Icon size={size} aria-hidden="true" />;
}
