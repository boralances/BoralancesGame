'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { FolderOpen, Save, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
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
    <div className="fixed inset-0 z-[80] grid place-items-center p-3">
      <div className="absolute inset-0 bg-canvas/70" onClick={onClose} aria-hidden="true" />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={t('Saved creations')} className="ui-floating ui-modal relative flex max-h-full w-full max-w-lg flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="ui-title-lg">{t('Saved creations')}</h2>
          <IconButton label={t('Close')} side="left" onClick={onClose}><X aria-hidden /></IconButton>
        </div>
        <form onSubmit={save} className="mt-4 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            aria-label={t('Name')}
            placeholder={t('Name')}
            className="ui-input flex-1"
          />
          <Button type="submit" variant="primary" className="min-h-10" icon={<Save aria-hidden />}>{t('Save')}</Button>
        </form>
        <p role="status" className="my-2 min-h-5 text-[13px] text-ink-2 break-words">{message}</p>
        {!creations.length && (
          <div className="ui-empty py-6">
            <FolderOpen aria-hidden />
            <p className="max-w-[44ch]">{t('Nothing saved yet. Name your work and save it to keep it in this browser.')}</p>
          </div>
        )}
        <ul className="-mx-1 min-h-0 divide-y divide-line-subtle overflow-y-auto overscroll-contain px-1">
          {creations.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <div className="text-sm font-semibold text-ink break-words">{c.name}</div>
                <div className="text-[13px] text-ink-3 tabular-nums">{TRACK_NAMES[c.track]} · {new Date(c.savedAt).toLocaleString(language)}</div>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" icon={<FolderOpen aria-hidden />} onClick={() => open(c)}>{t('Open')}</Button>
                <Button size="sm" variant={deleting === c.id ? 'danger' : 'ghost'} icon={<Trash2 aria-hidden />} onClick={() => remove(c.id)}>
                  {t(deleting === c.id ? 'Delete for good?' : 'Delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
