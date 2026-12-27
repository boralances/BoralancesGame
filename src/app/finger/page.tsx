'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Camera, CameraOff, Wifi } from 'lucide-react';
import { KeyCraftEmblem } from '@/components/brand/KeyCraftEmblem';
import { LatencyBadge, PhoneNeedsSite } from '@/components/writing/FingerCoach';
import { HandCamera } from '@/components/writing/HandCamera';
import { MountingGuide } from '@/components/writing/MountingGuide';
import { connectPhone } from '@/components/writing/pair';
import type { LinkInfo } from '@/components/writing/tipChannel';
import { useLabels } from '@/lib/i18n';
import { useGameStore, useHydrated } from '@/store/useGameStore';

const TOKEN = /^[a-f0-9]{32}$/;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

type Mode = 'idle' | 'paired' | 'preview';

export default function StudioPairing() {
  const { t } = useLabels();
  const hydrated = useHydrated();
  const savedLayout = useGameStore((s) => s.keyboardLayout);
  const link = useRef<ReturnType<typeof connectPhone> | null>(null);
  const [token, setToken] = useState('');
  const [isLocal, setIsLocal] = useState(false);
  const [mode, setMode] = useState<Mode>('idle');
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState('');
  const [info, setInfo] = useState<LinkInfo>({});
  const layout = info.layout ?? (hydrated ? savedLayout : 'ansi');

  useEffect(() => {
    const read = () => setToken(TOKEN.test(location.hash.slice(1)) ? location.hash.slice(1) : '');
    read();
    setIsLocal(LOCAL_HOSTS.includes(location.hostname));
    window.addEventListener('hashchange', read);
    return () => {
      window.removeEventListener('hashchange', read);
      link.current?.close();
    };
  }, []);

  function stop() {
    link.current?.close();
    link.current = null;
    setMode('idle');
    setConnected(false);
    setInfo({});
    setMessage(mode === 'paired' ? 'Disconnected. Scan a fresh code to pair again.' : '');
  }

  function pair() {
    if (!window.isSecureContext || !window.RTCPeerConnection) return setMessage('Open this page over HTTPS in Chrome or Safari.');
    setMessage('Pairing…');
    link.current = connectPhone(token, true, () => {}, (status) => {
      setMessage(status);
      setConnected(status === 'Phone connected');
      if (status !== 'Phone connected') setMode('idle');
    }, { onInfo: setInfo });
    setMode('paired');
  }

  function preview() {
    if (!window.isSecureContext) return setMessage('Open this page over HTTPS to use the camera.');
    setMessage('');
    setMode('preview');
  }

  return (
    <main className="min-h-dvh max-w-2xl mx-auto px-4 py-6 space-y-6 text-slate-100">
      <header className="flex items-center gap-3">
        <KeyCraftEmblem size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-teal-200">{t('Studio pairing')}</p>
          <h1 className="text-2xl font-bold leading-tight">{t('Keyboard camera')}</h1>
        </div>
        {connected && (info.latencyMs === undefined ? <Wifi className="w-5 h-5 text-teal-300" aria-label="Connected" /> : <LatencyBadge ms={info.latencyMs} />)}
      </header>

      <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3">
        <p>{token ? 'Your computer is waiting for this phone. Keep both on the same Wi-Fi.' : 'This page turns a phone or webcam into a finger coach for the typing lessons.'}</p>
        {mode === 'idle' ? (
          <button type="button" className="duo-btn duo-btn-green w-full px-5 py-3.5 text-base inline-flex items-center justify-center gap-2" onClick={token ? pair : preview}>
            <Camera className="w-5 h-5" /> {token ? 'Connect and open camera' : 'Try the camera here'}
          </button>
        ) : (
          <button type="button" className="studio-tool w-full min-h-12 inline-flex items-center justify-center gap-2" onClick={stop}>
            <CameraOff className="w-5 h-5" /> Stop camera
          </button>
        )}
        <p role="status" className="text-teal-200 empty:hidden">{message}</p>
        {mode !== 'idle' && <HandCamera send={(tips) => link.current?.send(tips)} layout={layout} t={t} />}
        <p className="text-sm text-slate-300">Video stays on this device. Only fingertip positions go to your computer.</p>
      </section>

      {!token && (isLocal ? <PhoneNeedsSite /> : (
        <section className="rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-2">
          <h2 className="font-bold">Pair this phone</h2>
          <ol className="list-decimal pl-5 space-y-1 text-slate-200">
            <li>Open a typing lesson on your computer.</li>
            <li>Choose Camera options, then Pair phone.</li>
            <li>Scan the code with this phone.</li>
          </ol>
        </section>
      ))}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t('Set up the camera')}</h2>
        <MountingGuide t={t} />
      </section>
      <Link href="/writing/writing-p1-c1" className="studio-tool inline-flex">Open typing lessons</Link>
    </main>
  );
}
