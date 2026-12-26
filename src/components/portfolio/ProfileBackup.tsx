'use client';

import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { useGameStore } from '@/store/useGameStore';
import { inspectProfile } from '@/store/persistence';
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
    <div className="space-y-3">
      <p className="text-sm text-slate-300">
        Your progress lives in this browser. Export a copy to keep it safe or to move to another device.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="duo-btn duo-btn-slate px-4 py-2.5 text-sm"
          onClick={() => {
            downloadBlob(new Blob([useGameStore.getState().exportProfileJson()], { type: 'application/json' }), 'keycraft-studio-profile.json');
            setNotice({ ok: true, text: 'Saved keycraft-studio-profile.json to your downloads.' });
          }}
        >
          <Download className="w-4 h-4" /> Export profile
        </button>
        <button type="button" className="duo-btn duo-btn-slate px-4 py-2.5 text-sm" onClick={() => input.current?.click()}>
          <Upload className="w-4 h-4" /> Import profile
        </button>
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
        <div role="alertdialog" aria-label="Confirm import" className="rounded-xl border border-amber-300/50 bg-amber-400/10 p-4 space-y-3 text-sm">
          <p>This file holds {pending.summary}. Importing it replaces the progress in this browser.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="studio-tool text-amber-200"
              onClick={() => {
                const ok = useGameStore.getState().importProfileJson(pending.json);
                setNotice(ok ? { ok, text: `Imported ${pending.summary}.` } : { ok, text: 'Import failed. Your progress is unchanged.' });
                setPending(null);
              }}
            >
              Replace my progress
            </button>
            <button type="button" autoFocus className="studio-tool" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </div>
      )}
      <p role="status" className={`text-sm font-semibold ${notice?.ok ? 'text-emerald-300' : 'text-rose-200'}`}>{notice?.text}</p>
    </div>
  );
}
