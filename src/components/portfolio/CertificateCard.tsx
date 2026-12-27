'use client';

import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { certificateCode, certificatePng, certificateSvg, type CertificateData } from '@/lib/certificate';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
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
        className="w-full h-auto rounded-control border border-line-subtle"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={busy}
          icon={<Download />}
          className="max-sm:min-h-10"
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
          {busy ? 'Creating PNG…' : 'Download PNG'}
        </Button>
        <Button icon={<Download />} className="max-sm:min-h-10" onClick={() => downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${file}.svg`)}>
          Download SVG
        </Button>
      </div>
      <p className="text-[13px] leading-5 text-ink-3">The code is a checksum of the numbers on the certificate. It changes when any of them change.</p>
      {error && <StatusCard role="alert" tone="bad">{error}</StatusCard>}
    </div>
  );
}
