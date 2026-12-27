'use client';

import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { inspectProfile } from '@/store/persistence';
import { Button } from '@/components/ui/Button';
import { StatusCard } from '@/components/ui/Status';
import { downloadBlob } from '@/lib/download';

type Notice = { ok: boolean; text: string };

export function ProfileBackup() {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ json: string; summary: string } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const read = async (file: File) => {
    setPending(null);
    try {
      const json = await file.text();
      const result = inspectProfile(json, useGameStore.getState());
      if (result.ok) {
        setNotice(null);
        setPending({ json, summary: result.text });
      } else setNotice(result);
    } catch {
      setNotice({ ok: false, text: 'The browser could not read this file. Your progress is unchanged.' });
    }
  };

  return (
    <div className="space-y-4">
      <p className="ui-body">
        Your progress lives in this browser. Export a copy to keep it safe or to move to another device.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          icon={<Download />}
          className="max-sm:min-h-10"
          onClick={() => {
            downloadBlob(new Blob([useGameStore.getState().exportProfileJson()], { type: 'application/json' }), 'keycraft-studio-profile.json');
            setNotice({ ok: true, text: 'Saved keycraft-studio-profile.json to your downloads.' });
          }}
        >
          Export profile
        </Button>
        <Button icon={<Upload />} className="max-sm:min-h-10" onClick={() => input.current?.click()}>
          Import profile
        </Button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          aria-label="Profile file"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void read(file);
          }}
        />
      </div>
      {pending && (
        <StatusCard role="alertdialog" aria-label="Confirm import" tone="warn">
          <p>This file holds {pending.summary}. Importing it replaces the progress in this browser.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="danger"
              className="max-sm:min-h-10"
              onClick={() => {
                const ok = useGameStore.getState().importProfileJson(pending.json);
                setNotice(ok ? { ok, text: `Imported ${pending.summary}.` } : { ok, text: 'Import failed. Your progress is unchanged.' });
                setPending(null);
              }}
            >
              Replace my progress
            </Button>
            <Button autoFocus className="max-sm:min-h-10" onClick={() => setPending(null)}>Cancel</Button>
          </div>
        </StatusCard>
      )}
      <div role="status">{notice && <StatusCard tone={notice.ok ? 'ok' : 'bad'}>{notice.text}</StatusCard>}</div>
    </div>
  );
}
