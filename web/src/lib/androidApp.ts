import { useEffect, useState } from 'react';

export interface AndroidApp { version: string; size: string }
export const onAndroid = () => /Android/.test(navigator.userAgent);

/** Android app ki file, agar is server ke paas hai (server: apk.js). Na ho to null, aur button kahin nahi dikhta. */
export function useAndroidApp(wanted = true): AndroidApp | null {
  const [app, setApp] = useState<AndroidApp | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let here = true;
    fetch('/api/app').then((r) => (r.ok ? r.json() : null)).then((a: { version?: string | null; size?: number } | null) => {
      if (here && a?.version && a.size) setApp({ version: a.version, size: `${Math.max(1, Math.round(a.size / 1e6))} MB` });
    }).catch(() => {});
    return () => { here = false; };
  }, [wanted]);
  return app;
}
