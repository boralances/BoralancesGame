import { useEffect, useRef } from 'react';
import type { TrackId } from '@/store/useGameStore';

/** What a free sandbox offers so its work can be saved by name and opened again. */
export interface WorkspaceAccess {
  read: () => unknown;
  /** Throws when the data cannot be opened. */
  open: (data: unknown) => void;
}

const workspaces: Partial<Record<TrackId, WorkspaceAccess>> = {};

/** Called by a sandbox engine. Pass null in graded exercises, where saved work must not be loaded. */
export function useWorkspaceAccess(track: TrackId, access: WorkspaceAccess | null): void {
  const latest = useRef(access);
  latest.current = access;
  const enabled = access !== null;
  useEffect(() => {
    if (!enabled) return;
    const entry: WorkspaceAccess = { read: () => latest.current!.read(), open: (data) => latest.current!.open(data) };
    workspaces[track] = entry;
    return () => {
      if (workspaces[track] === entry) delete workspaces[track];
    };
  }, [track, enabled]);
}

export const workspaceAccess = (track: TrackId): WorkspaceAccess | undefined => workspaces[track];

export interface Creation {
  id: string;
  name: string;
  track: TrackId;
  savedAt: number;
  data: unknown;
}

const KEY = 'keycraft.creations.v1';
export const MAX_CREATIONS = 60;

export function readCreations(): Creation[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (c): c is Creation =>
        !!c && typeof c.id === 'string' && typeof c.name === 'string' && Number.isFinite(c.savedAt) &&
        ['blender', 'blueprints', 'coding'].includes(c.track) && c.data != null
    );
  } catch {
    return [];
  }
}

/** False when the browser refuses, usually because its storage is full. */
export function writeCreations(creations: Creation[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(creations));
    return true;
  } catch {
    return false;
  }
}

const OPEN_KEY = 'keycraft.open-creation';

/** Asks the next sandbox page to open a creation. */
export function requestCreation(id: string): void {
  sessionStorage.setItem(OPEN_KEY, id);
}

export function requestedCreation(track: TrackId): Creation | undefined {
  const id = sessionStorage.getItem(OPEN_KEY);
  return id ? readCreations().find((c) => c.id === id && c.track === track) : undefined;
}

export const clearRequestedCreation = (): void => sessionStorage.removeItem(OPEN_KEY);

/** Saving again under the same name in the same sandbox replaces the earlier version. */
export function addCreation(creations: Creation[], next: Creation): Creation[] {
  return [next, ...creations.filter((c) => c.track !== next.track || c.name !== next.name)].slice(0, MAX_CREATIONS);
}
