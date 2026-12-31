import type { ReactNode } from 'react';
import { create } from 'zustand';
import { onAndroid, useAndroidApp } from '../lib/androidApp';
import { native } from '../lib/local';
import { useApp } from '../state/store';
import { Button, Icon, Logo } from './basics';

interface InstallEvent extends Event { prompt(): Promise<unknown>; userChoice: Promise<unknown> }
const useInstall = create(() => ({ event: null as InstallEvent | null, installed: false }));
export function watchInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useInstall.setState({ event: e as InstallEvent }); });
  addEventListener('appinstalled', () => useInstall.setState({ event: null, installed: true }));
}
/** Browser aik event par aik hi dafa poochta hai. Mana karne par woh aam taur par foran naya bhejta hai; na bheje to button hat jata hai, bekar nahi khara rehta. */
async function ask() {
  const { event } = useInstall.getState();
  await event?.prompt().catch(() => {});
  await event?.userChoice;
  setTimeout(() => { if (useInstall.getState().event === event) useInstall.setState({ event: null }); }, 1000);
}

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** Installed app mein chal raha hai, browser ki tab mein nahi. */
export const inApp = () => !!native || matchMedia('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;

/** Settings ka aakhir: sirf computer ki website par, aik halki si line. Phone par log app se hi aate hain, aur iPhone yeh event deta hi nahi. */
export function Install() {
  const { event, installed } = useInstall();
  if (!event || installed || inApp() || /Android/.test(navigator.userAgent)) return null;
  return (
    <footer className="foot-install">
      <Button id="settings-install" onClick={() => void ask()}><Logo />Install Enclave</Button>
    </footer>
  );
}

/** Login page: Enclave ko device par lane ka rasta. */
export function GetApp() {
  const { event, installed } = useInstall();
  const invited = useApp((s) => !!s.inviteCode);
  const android = useAndroidApp(onAndroid() && !inApp());
  if (inApp()) return null;
  const card = installed ? <div className="get is-done" role="status"><Face name="Enclave is installed" note="Open it from your home screen or apps" /><Icon name="one" /></div>
    : event ? <Button className="get" onClick={() => void ask()}><Face name="Install Enclave" note="Always up to date" /><Icon name="save" /></Button>
    : isApple() ? <div className="get"><Face name="Install Enclave" note={<>In Safari, tap Share, then <b>Add to Home Screen</b></>} /></div>
    : null;
  if (!card && !android) return null;
  return (
    <div id="get-app" className="get-app">
      {android && <a className="get" href="/enclave.apk" download><Face name="Download the Android app" note={`Version ${android.version}, ${android.size}`} /><Icon name="save" /></a>}
      {card}
      {invited && <p className="hint">After installing, paste your invite link there.</p>}
    </div>
  );
}
const Face = ({ name, note }: { name: string; note: ReactNode }) => <><i className="get-face"><Logo /></i><span><strong>{name}</strong><small>{note}</small></span></>;
