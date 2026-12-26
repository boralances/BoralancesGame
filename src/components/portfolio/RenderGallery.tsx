'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, Trash2 } from 'lucide-react';
import { useGameStore, type PortfolioSnapshot } from '@/store/useGameStore';
import { MAX_SNAPSHOTS } from '@/store/persistence';
import { downloadUrl } from '@/lib/download';

function fileName({ title, dataUrl }: PortfolioSnapshot) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'render';
  return `${slug}.${dataUrl.slice(11).split(';')[0] === 'jpeg' ? 'jpg' : dataUrl.slice(11).split(';')[0]}`;
}

export function RenderGallery() {
  const snapshots = useGameStore((s) => s.portfolioSnapshots);
  const removeSnapshot = useGameStore((s) => s.removeSnapshot);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (!snapshots.length)
    return (
      <p className="text-sm text-slate-300">
        No renders yet. Open the <Link href="/sandbox/blender" className="text-sky-200 underline">Blender sandbox</Link>, press F12 and pin the image here.
      </p>
    );

  return (
    <>
      <p className="text-sm text-slate-300">
        {snapshots.length} of {MAX_SNAPSHOTS} places used. A new render replaces the oldest one when the gallery is full.
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[...snapshots].reverse().map((shot) => (
          <li key={shot.id} className="rounded-xl overflow-hidden bg-slate-800">
            {/* Stored thumbnails are data URLs, which next/image cannot optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.dataUrl} alt={`Render: ${shot.title}`} width={640} height={400} className="w-full aspect-[8/5] object-cover" />
            <div className="p-3 space-y-2">
              <p className="font-semibold break-words">{shot.title}</p>
              <p className="text-xs text-slate-400">{shot.createdAt.slice(0, 10)}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="studio-tool flex items-center gap-1.5" onClick={() => downloadUrl(shot.dataUrl, fileName(shot))}>
                  <Download className="w-4 h-4" /> Download
                </button>
                <button
                  type="button"
                  className={`studio-tool flex items-center gap-1.5 ${confirmId === shot.id ? 'text-rose-200' : ''}`}
                  onBlur={() => setConfirmId(null)}
                  onClick={() => (confirmId === shot.id ? removeSnapshot(shot.id) : setConfirmId(shot.id))}
                >
                  <Trash2 className="w-4 h-4" /> {confirmId === shot.id ? 'Confirm delete' : 'Delete'}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
