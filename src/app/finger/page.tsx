'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Keyboard, Wifi } from 'lucide-react';
import { StudioPageHeader } from '@/components/layout/StudioPageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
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
    <>
      <StudioPageHeader
        trackBadge={t('Studio pairing')}
        title={t('Keyboard camera')}
        subtitle={token ? 'Your computer is waiting for this phone. Keep both on the same Wi-Fi.' : 'This page turns a phone or webcam into a finger coach for the typing lessons.'}
        actions={connected && (info.latencyMs === undefined ? <Badge tone="ok" icon={<Wifi aria-hidden="true" />}>Connected</Badge> : <LatencyBadge ms={info.latencyMs} />)}
      />
      <main className="ui-page space-y-8">
        <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
          <section className="ui-card space-y-4 p-5">
            {mode === 'idle' ? (
              <Button variant="primary" size="lg" className="w-full" icon={<Camera aria-hidden="true" />} onClick={token ? pair : preview}>
                {token ? 'Connect and open camera' : 'Try the camera here'}
              </Button>
            ) : (
              <Button size="lg" className="w-full" icon={<CameraOff aria-hidden="true" />} onClick={stop}>Stop camera</Button>
            )}
            <p role="status" className="ui-body font-semibold text-ink empty:hidden">{message}</p>
            {mode !== 'idle' && <HandCamera send={(tips) => link.current?.send(tips)} layout={layout} t={t} />}
            <p className="ui-body">Video stays on this device. Only fingertip positions go to your computer.</p>
          </section>

          {!token && (isLocal ? <PhoneNeedsSite /> : (
            <section className="ui-card space-y-3 p-5">
              <h2 className="ui-title">Pair this phone</h2>
              <ol className="ui-body list-decimal space-y-1 pl-5">
                <li>Open a typing lesson on your computer.</li>
                <li>Choose Camera options, then Pair phone.</li>
                <li>Scan the code with this phone.</li>
              </ol>
            </section>
          ))}
        </div>
        <section className="space-y-3">
          <h2 className="ui-title">{t('Set up the camera')}</h2>
          <MountingGuide t={t} />
        </section>
        <ButtonLink href="/writing/writing-p1-c1" icon={<Keyboard aria-hidden="true" />}>Open typing lessons</ButtonLink>
      </main>
    </>
  );
}
