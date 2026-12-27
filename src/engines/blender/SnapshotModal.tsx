'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, Download, Pin, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
import { getTrackMeta } from '@/data/lessons';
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
      className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/80 p-3"
      style={{ '--accent': getTrackMeta('blender').accentHex } as React.CSSProperties}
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
        className="ui-floating ui-modal max-h-full w-full max-w-2xl overflow-y-auto p-5 outline-none"
      >
        <div className="mb-4 flex items-center gap-2.5">
          <Camera className="size-5 text-ink-3" aria-hidden />
          <h2 id={headingId} className="ui-title-lg">Studio snapshot</h2>
          <Button size="sm" variant="ghost" className="ml-auto" icon={<X aria-hidden />} onClick={onClose}>
            Close (Esc)
          </Button>
        </div>

        {image && preview ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview}
              alt="Render of your Blender scene"
              className="mx-auto max-h-[48vh] max-w-full rounded-card border border-line"
            />
            <p className="ui-micro mt-2 text-center">
              PNG {image.width} × {image.height} px
            </p>
            <form
              className="mt-4 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                pin();
              }}
            >
              <label className="block text-[13px] font-semibold text-ink-2">
                Title
                <input
                  value={title}
                  maxLength={60}
                  readOnly={pinned}
                  onChange={(e) => setTitle(e.target.value)}
                  className="ui-input mt-1.5 read-only:opacity-70"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {/* aria-disabled keeps keyboard focus on the button after pinning. */}
                <Button type="submit" variant="primary" className="min-h-10" aria-disabled={pinned} icon={pinned ? <Check aria-hidden /> : <Pin aria-hidden />}>
                  {pinned ? 'Pinned' : 'Pin to portfolio gallery'}
                </Button>
                <Button className="min-h-10" icon={<Download aria-hidden />} onClick={download}>Download PNG</Button>
              </div>
            </form>
            <p className="mt-3 text-[13px] text-ink-3 tabular-nums">
              The gallery keeps your {MAX_SNAPSHOTS} newest pictures ({galleryCount} of {MAX_SNAPSHOTS} used).
              {!pinned && galleryCount >= MAX_SNAPSHOTS && ' Pinning this one removes the oldest.'}
            </p>
          </>
        ) : (
          <StatusCard role="alert" tone="bad">The 3D viewport did not return a picture. Close this window and select Render again.</StatusCard>
        )}
        <p
          role="status"
          className={`text-sm font-semibold ${status ? 'mt-2' : ''} ${
            status?.kind === 'error' ? 'text-bad' : 'text-ok'
          }`}
        >
          {status?.text}
        </p>
      </div>
    </div>,
    document.body
  );
}
