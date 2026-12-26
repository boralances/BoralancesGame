'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, Download, Pin, X } from 'lucide-react';
import { MAX_SNAPSHOTS } from '@/store/persistence';
import { useGameStore } from '@/store/useGameStore';
import { encodeThumbnail, snapshotFileName } from './snapshot';

type Status = { kind: 'success' | 'error'; text: string } | null;

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href]';

/** Save to the gallery. If the browser refuses to store it, put the gallery back as it was. */
function pinSnapshot(title: string, thumbnail: string): Status {
  const before = useGameStore.getState().portfolioSnapshots;
  try {
    return useGameStore.getState().addSnapshot(title, thumbnail)
      ? { kind: 'success', text: 'Pinned. Open your portfolio to see it.' }
      : { kind: 'error', text: 'The gallery rejected this picture. Download the PNG instead.' };
  } catch {
    try {
      useGameStore.setState({ portfolioSnapshots: before });
    } catch {
      // Storage is still full; the in-memory gallery is already restored.
    }
    return {
      kind: 'error',
      text: 'Not pinned: browser storage is full. Remove a gallery picture or download the PNG.',
    };
  }
}

export function SnapshotModal({
  image,
  onClose,
}: {
  image: HTMLCanvasElement | null;
  onClose: () => void;
}) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [title, setTitle] = useState('Studio render');
  const [status, setStatus] = useState<Status>(null);
  const [pinned, setPinned] = useState(false);
  const galleryCount = useGameStore((s) => s.portfolioSnapshots.length);
  const preview = useMemo(() => image?.toDataURL('image/png') ?? null, [image]);

  useEffect(() => {
    const opener = document.activeElement;
    dialogRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // Window capture runs before every page shortcut, so stopping here silences all of them.
  // Typing and button activation are browser defaults and still work.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'F12') {
        e.preventDefault();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        const items = Array.from(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
        if (!dialog || !items.length) return;
        e.preventDefault();
        const current = items.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey
          ? current <= 0 ? items.length - 1 : current - 1
          : (current + 1) % items.length;
        items[next].focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const download = () => {
    image?.toBlob((blob) => {
      if (!blob) {
        setStatus({ kind: 'error', text: 'The browser could not create the PNG. Render again.' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = snapshotFileName(title);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, 'image/png');
  };

  const pin = () => {
    if (!image || pinned) return;
    const thumbnail = encodeThumbnail(image);
    const result: Status = thumbnail
      ? pinSnapshot(title, thumbnail)
      : { kind: 'error', text: 'This picture could not be made small enough. Download the PNG instead.' };
    setStatus(result);
    setPinned(result?.kind === 'success');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="liquid-glass-strong w-full max-w-2xl max-h-full overflow-y-auto rounded-2xl p-4 text-slate-100 outline-none"
      >
        <div className="mb-3 flex items-center gap-2">
          <Camera className="h-5 w-5 text-orange-300" aria-hidden />
          <h2 id={headingId} className="text-base font-extrabold">Studio Snapshot</h2>
          <button type="button" className="studio-tool ml-auto flex items-center gap-1.5" onClick={onClose}>
            <X className="h-3.5 w-3.5" aria-hidden />
            Close (Esc)
          </button>
        </div>

        {image && preview ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="Render of your Blender scene"
              className="mx-auto max-h-[48vh] max-w-full rounded-xl border border-white/15"
            />
            <p className="mt-1.5 text-center font-mono text-xs text-slate-300">
              PNG {image.width} × {image.height} px
            </p>
            <form
              className="mt-3 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                pin();
              }}
            >
              <label className="block text-xs font-bold text-slate-200">
                Title
                <input
                  value={title}
                  maxLength={60}
                  readOnly={pinned}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-white/15 bg-slate-950 px-3 py-2 text-sm font-medium text-white read-only:opacity-70"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="duo-btn duo-btn-cyan px-4 py-2 text-sm" onClick={download}>
                  <Download className="h-4 w-4" aria-hidden />
                  Download PNG
                </button>
                {/* aria-disabled keeps keyboard focus on the button after pinning. */}
                <button
                  type="submit"
                  aria-disabled={pinned}
                  className="duo-btn duo-btn-orange px-4 py-2 text-sm aria-disabled:opacity-60"
                >
                  {pinned ? <Check className="h-4 w-4" aria-hidden /> : <Pin className="h-4 w-4" aria-hidden />}
                  {pinned ? 'Pinned' : 'Pin to portfolio gallery'}
                </button>
              </div>
            </form>
            <p className="mt-3 text-xs text-slate-300">
              The gallery keeps your {MAX_SNAPSHOTS} newest pictures ({galleryCount} of {MAX_SNAPSHOTS} used).
              {!pinned && galleryCount >= MAX_SNAPSHOTS && ' Pinning this one removes the oldest.'}
            </p>
          </>
        ) : (
          <p role="alert" className="rounded-xl bg-rose-500/15 p-4 text-sm text-rose-100">
            The 3D viewport did not return a picture. Close this window and select Render again.
          </p>
        )}
        <p
          role="status"
          className={`text-sm font-semibold ${status ? 'mt-2' : ''} ${
            status?.kind === 'error' ? 'text-rose-200' : 'text-emerald-200'
          }`}
        >
          {status?.text}
        </p>
      </div>
    </div>,
    document.body
  );
}
