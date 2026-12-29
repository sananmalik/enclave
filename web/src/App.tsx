import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CallBar, CallRoom } from './dialogs/Call';
import { Camera } from './dialogs/Camera';
import { BirthdayPicker } from './dialogs/Birthday';
import { CharacterMaker } from './dialogs/Character';
import { Confirm } from './dialogs/Confirm';
import { FolderEditor, FolderPicker } from './dialogs/Folders';
import { GameMaker, LudoRoom } from './dialogs/Game';
import { Go } from './dialogs/Go';
import { Info } from './dialogs/Info';
import { Clearing } from './dialogs/Library';
import { OnceViewer, Preview } from './dialogs/Media';
import { Viewer } from './dialogs/Viewer';
import { Menu } from './dialogs/Menu';
import { AddContact, GroupEditor } from './dialogs/People';
import { usePicks } from './dialogs/Picks';
import { NoteMaker, NoteView } from './dialogs/Note';
import { PollMaker } from './dialogs/Poll';
import { ScheduleMaker } from './dialogs/Schedule';
import { CallLater } from './dialogs/Later';
import { StoryMaker, StoryViewer } from './dialogs/Story';
import { LockScreen, PinDialog } from './dialogs/Lock';
import { ChangePassword, DeleteAccount, EmailAddress } from './dialogs/Account';
import { Settings } from './dialogs/Settings';
import { onPhone, shift, usePhone, useWide } from './lib/motion';
import { Auth } from './screens/Auth';
import { ChatView } from './screens/ChatView';
import { Sidebar } from './screens/Sidebar';
import { useBeside, usePlace } from './state/callplace';
import { get, useApp } from './state/store';
import { land } from './lib/landing';
import { session } from './lib/session';
import { HomeGhost } from './ui/Ghost';

export function App() {
  const phase = useApp((s) => s.phase);
  const [late, setLate] = useState(false); // login hai magar list abhi nahi aayi: logo ki jagah home ka saaya
  useEffect(() => {
    if (phase !== 'boot' || !session.any()) return;
    const t = setTimeout(() => setLate(true), 350);
    return () => clearTimeout(t);
  }, [phase]);
  const ghost = late && phase === 'boot';
  useLayoutEffect(() => {
    const boot = document.getElementById('boot')!;
    if (phase === 'boot' && !ghost) boot.hidden = false;
    else land(boot, get().locked || (!!get().current && onPhone())); // tala ya chat upar ho to logo ki jagah nazar nahi aati
    if (phase === 'boot') return;
    document.documentElement.dataset.ready = ''; // theme.js ko: app chal pari
    sessionStorage.removeItem('baithak.boot');
  }, [phase, ghost]);
  return <>{ghost && <HomeGhost />}{phase === 'auth' && <Auth />}{phase === 'app' && <Main />}<Confirm /></>;
}

function Main() {
  const chat = useApp((s) => s.chats.get(s.current ?? s.next ?? ''));
  const shown = useApp((s) => !!s.current);
  const current = useApp((s) => s.current);
  const wide = useWide();
  const away = useApp((s) => !!s.settings);
  const beside = useApp((s) => !!s.current && !s.settings && (s.info?.view === 'chat' || s.info?.view === 'library') && s.info.chat === s.current) && wide;
  const phone = usePhone();
  const place = usePlace();
  const paned = useBeside();
  const covered = place === 'room' && !phone;
  const app = useRef<HTMLDivElement>(null);
  const was = useRef({ beside, current });
  useLayoutEffect(() => {
    if (was.current.beside !== beside && was.current.current === current) shift(app.current!, 'beside');
    was.current = { beside, current };
  }, [beside, current]);
  const [picks, inputs] = usePicks();
  return (
    <>
      <CallBar on={place === 'bar'} />
      <div id="app" ref={app} className={`app${(chat && shown) || paned ? ' in-chat' : ''}${beside ? ' beside' : ''}${place === 'strip' ? ' with-call' : ''}`}>
        <Sidebar />
        {chat && <section className={`chat${shown ? '' : ' waiting'}`} inert={away || covered}><ChatView key={chat.id} chat={chat} /></section>}
        <Settings />
        {!phone && <CallRoom place={place} />}
      </div>
      {/* Tarteeb ahem hai: baad wala upar hota hai, aur phone ka back button aakhri ko pehle band karta hai. */}
      <Go />
      <Menu picks={picks} />
      <Info />
      <Viewer />
      <Clearing />
      <OnceViewer />
      <Preview />
      <Camera />
      <GroupEditor />
      <PollMaker />
      <GameMaker />
      <LudoRoom />
      <FolderPicker />
      <FolderEditor />
      <ScheduleMaker />
      <StoryViewer />
      <StoryMaker />
      <NoteView />
      <NoteMaker />
      <CharacterMaker />
      <BirthdayPicker />
      <AddContact />
      <DeleteAccount />
      <ChangePassword />
      <EmailAddress />
      <PinDialog />
      <CallLater />
      {phone && <CallRoom place={place} />}
      <LockScreen />
      {inputs}
    </>
  );
}
