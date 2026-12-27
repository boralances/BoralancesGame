'use client';

import { useState } from 'react';
import { Download, Image as ImageIcon, Trash2 } from 'lucide-react';
import { useGameStore, type PortfolioSnapshot } from '@/store/useGameStore';
import { MAX_SNAPSHOTS } from '@/store/persistence';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { EmptyState } from '@/components/ui/Status';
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
      <EmptyState className="flex-1" icon={<ImageIcon />} title="No renders yet" action={<ButtonLink href="/sandbox/blender">Open the Blender sandbox</ButtonLink>}>
        Press <kbd className="ui-kbd">F12</kbd> in the sandbox and pin the image here.
      </EmptyState>
    );

  return (
    <>
      <p className="ui-body tabular-nums">
        {snapshots.length} of {MAX_SNAPSHOTS} places used. A new render replaces the oldest one when the gallery is full.
      </p>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...snapshots].reverse().map((shot) => (
          <li key={shot.id} className="ui-inset overflow-hidden">
            {/* Stored thumbnails are data URLs, which next/image cannot optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={shot.dataUrl} alt={`Render: ${shot.title}`} width={640} height={400} className="w-full aspect-[8/5] object-cover" />
            <div className="p-3 space-y-3">
              <div>
                <p className="text-sm font-semibold break-words">{shot.title}</p>
                <p className="ui-micro">{shot.createdAt.slice(0, 10)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="max-sm:min-h-10" icon={<Download />} onClick={() => downloadUrl(shot.dataUrl, fileName(shot))}>
                  Download
                </Button>
                <Button
                  size="sm"
                  className="max-sm:min-h-10"
                  variant={confirmId === shot.id ? 'danger' : 'ghost'}
                  icon={<Trash2 />}
                  onBlur={() => setConfirmId(null)}
                  onClick={() => (confirmId === shot.id ? removeSnapshot(shot.id) : setConfirmId(shot.id))}
                >
                  {confirmId === shot.id ? 'Confirm delete' : 'Delete'}
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
