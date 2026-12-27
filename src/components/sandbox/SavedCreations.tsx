'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FolderOpen, Save, Trash2, X } from 'lucide-react';
import { useDialogFocus } from '@/hooks/useDialogFocus';
import { addCreation, readCreations, requestCreation, workspaceAccess, writeCreations, type Creation } from '@/lib/creations';
import { useLabels } from '@/lib/i18n';
import type { TrackId } from '@/store/useGameStore';

const TRACK_NAMES: Partial<Record<TrackId, string>> = { blender: 'Blender 3D', blueprints: 'UE5 Blueprints', coding: 'VS Code' };

interface SavedCreationsProps {
  track: TrackId;
  onClose: () => void;
}

/** Work saved by name in this browser. Opening one for another sandbox goes there first. */
export function SavedCreations({ track, onClose }: SavedCreationsProps) {
  const { t, language } = useLabels();
  const router = useRouter();
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  const [creations, setCreations] = useState(readCreations);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  function save(e: React.FormEvent) {
    e.preventDefault();
    const access = workspaceAccess(track);
    if (!access) return setMessage(t('The sandbox is still loading. Try again in a moment.'));
    const title = name.trim() || `${TRACK_NAMES[track]} ${new Date().toLocaleString(language)}`;
    const next = addCreation(creations, { id: crypto.randomUUID?.() ?? String(Date.now()), name: title, track, savedAt: Date.now(), data: access.read() });
    if (!writeCreations(next)) return setMessage(t('This browser has no room left. Delete a creation and save again.'));
    setCreations(next);
    setName('');
    setMessage(`${t('Saved')}: ${title}`);
  }

  function open(creation: Creation) {
    if (creation.track !== track) {
      requestCreation(creation.id);
      router.push(`/sandbox/${creation.track}`);
      return;
    }
    try {
      workspaceAccess(track)!.open(creation.data);
      onClose();
    } catch {
      setMessage(t('This creation could not be opened.'));
    }
  }

  function remove(id: string) {
    if (deleting !== id) return setDeleting(id);
    const next = creations.filter((c) => c.id !== id);
    if (writeCreations(next)) setCreations(next);
    setDeleting(null);
  }

  return (
    <div className="fixed inset-0 z-[80]">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t('Saved creations')} className="absolute inset-y-0 right-0 w-[min(92vw,380px)] overflow-y-auto overscroll-contain bg-[#0f1625] border-l border-white/15 p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white">{t('Saved creations')}</h2>
          <button type="button" aria-label={t('Close')} onClick={onClose} className="studio-tool size-10 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={save} className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            aria-label={t('Name')}
            placeholder={t('Name')}
            className="min-w-0 flex-1 rounded-xl bg-black/40 border border-white/20 px-3 py-2 text-base text-white"
          />
          <button className="studio-tool inline-flex items-center gap-1.5"><Save className="w-4 h-4" /> {t('Save')}</button>
        </form>
        <p role="status" className="text-sm text-teal-200 min-h-5">{message}</p>
        {!creations.length && <p className="text-sm text-slate-300">{t('Nothing saved yet. Name your work and save it to keep it in this browser.')}</p>}
        <ul className="space-y-2">
          {creations.map((c) => (
            <li key={c.id} className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
              <div className="font-semibold text-white break-words">{c.name}</div>
              <div className="text-xs text-slate-300">{TRACK_NAMES[c.track]} · {new Date(c.savedAt).toLocaleString(language)}</div>
              <div className="flex gap-2">
                <button type="button" className="studio-tool inline-flex items-center gap-1.5" onClick={() => open(c)}><FolderOpen className="w-4 h-4" /> {t('Open')}</button>
                <button type="button" className="studio-tool inline-flex items-center gap-1.5" onClick={() => remove(c.id)}><Trash2 className="w-4 h-4" /> {t(deleting === c.id ? 'Delete for good?' : 'Delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
