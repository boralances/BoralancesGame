'use client';

import { useEffect } from 'react';
import { CrashScreen } from '@/components/common/CrashScreen';

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return <CrashScreen digest={error.digest} reset={reset} />;
}
