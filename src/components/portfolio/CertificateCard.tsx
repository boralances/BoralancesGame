'use client';

import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { certificateCode, certificatePng, certificateSvg, type CertificateData } from '@/lib/certificate';
import { downloadBlob } from '@/lib/download';

export function CertificateCard({ data }: { data: CertificateData }) {
  const svg = useMemo(() => certificateSvg(data), [data]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = `keycraft-certificate-${certificateCode(data)}`;

  return (
    <div className="space-y-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
        alt={`Certificate for ${data.name}, ${data.title}, code ${certificateCode(data)}`}
        width={2400}
        height={1600}
        className="w-full h-auto rounded-xl"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          className="duo-btn duo-btn-cyan px-4 py-2.5 text-sm disabled:opacity-60"
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              downloadBlob(await certificatePng(data), `${file}.png`);
            } catch {
              setError('The PNG could not be created in this browser. The SVG download still works.');
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download className="w-4 h-4" /> {busy ? 'Creating PNG…' : 'Download PNG'}
        </button>
        <button type="button" className="duo-btn duo-btn-slate px-4 py-2.5 text-sm" onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${file}.svg`)}>
          <Download className="w-4 h-4" /> Download SVG
        </button>
      </div>
      <p className="text-xs text-slate-400">The code is a checksum of the numbers on the certificate. It changes when any of them change.</p>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    </div>
  );
}
