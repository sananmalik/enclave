import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import * as crypt from './lib/crypto';
import { readMessageLink } from './lib/format';
import { comeAlive } from './lib/life';
import { toast } from './lib/motion';
import { api, codeOf, errorText } from './lib/net';
import { session } from './lib/session';
import { watchErrors } from './lib/trouble';
import { acceptInvite } from './state/actions';
import { watchChats, watchWorker } from './state/notify';
import { watchTouch } from './lib/haptic';
import { watchBack, watchKeys } from './state/keys';
import { closeChat, goBack } from './state/open';
import { listPath } from './state/keep';
import { takeShared, watchShared } from './state/share';
import { keepDrafts } from './state/drafts';
import { finishRecording } from './state/recorder';
import { watchCalls } from './state/call';
import { watchRooms } from './state/room';
import { get, set } from './state/store';
import type { FreshList } from './types';
import { heardElsewhere, openFromOutside, setWanted, signOut, start, watchConnection, groupLink, watchLogin } from './state/sync';
import { afterCrash } from './state/report';
import { watchTheme } from './state/theme';
import { Boundary } from './ui/Boundary';
import { watchInstall } from './ui/Install';

// ---------- Android app aur service worker yahan se baat karte hain ----------
window.baithak = {
  // Notification dabane par woh chat khulti hai.
  open: openFromOutside,
  nudge: heardElsewhere,
  // Phone ka back button. false ka matlab: app khud peeche chali jaye.
  back() {
    const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]:not(.at-chat)')].at(-1);
    const s = get();
    if (s.locked) return false;
    if (dialog) dialog.dispatchEvent(new Event('cancel', { cancelable: true })); // Escape jaisa
    else if (s.emoji) set({ emoji: false });
    else if (s.recording) void finishRecording(false);
    else if (s.picked) set({ picked: null });
    else if (s.current) goBack();
    else return false;
    return true;
  },
};

watchErrors();
watchTheme();
watchInstall();
comeAlive();
watchChats();
watchConnection();
watchCalls();
watchRooms();
watchWorker();
watchKeys();
watchBack();
watchTouch();
watchShared();
addEventListener('pagehide', keepDrafts);
// Drop ki jagah se bahar chhori hui file app ko band karke khud na khul jaye.
for (const kind of ['dragover', 'drop'] as const) addEventListener(kind, (e) => e.preventDefault());
// Jis jagah likhai select nahi hoti, wahan click par browser purana selection khud nahi hatata. Likhne ke khaane ka selection apna hai, use na chherein.
addEventListener('mousedown', (e) => {
  const chosen = getSelection();
  if (e.button || !chosen || chosen.isCollapsed || document.activeElement?.matches('input, textarea')) return;
  if (getComputedStyle(e.target as Element).userSelect === 'none') chosen.removeAllRanges();
});
addEventListener('popstate', () => { if (get().me && !(history.state as { chat?: string } | null)?.chat) closeChat(); });
// Deewar par din ka waqt: subah, din, shaam, raat.
const sky = () => { const h = new Date().getHours(); document.documentElement.dataset.sky = h < 5 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
sky();
setInterval(() => { sky(); const today = new Date().setHours(0, 0, 0, 0); set(today !== get().today ? { today } : {}); /* khali bhi: jis mood ka waqt poora hua woh utar jaye */ }, 30_000);

createRoot(document.getElementById('root')!).render(<StrictMode><Boundary><App /></Boundary></StrictMode>);

// ---------- shuruaat ----------
history.replaceState(null, '');
// Invite code # ke baad hota hai, is liye link kholne par server ke log mein nahi jata.
const fromLink = (name: string) => new URLSearchParams(location.hash.slice(1)).get(name) ?? '';
function linkWhileSignedIn(code: string) {
  const group = fromLink('group');
  history.replaceState(history.state, '', '/');
  if (code) acceptInvite(code).catch((e: unknown) => toast(errorText(e)));
  if (group) groupLink(group);
}
// Group ka link: login ke baad darkhwast jati hai.
const groupAtStart = fromLink('group');
if (groupAtStart) sessionStorage.setItem('baithak.group', groupAtStart);
const shared = fromLink('shared');
if (shared) { history.replaceState(null, '', '/'); void takeShared(shared); }
const invite = fromLink('invite');
setWanted(fromLink('open') || null, readMessageLink(location.href, location.origin)?.cid ?? null);
addEventListener('hashchange', () => {
  const there = get().me ? readMessageLink(location.href, location.origin) : null; // app khuli ho aur link address mein aaye
  const code = fromLink('invite');
  const group = fromLink('group');
  if (there) openFromOutside(there.chat, there.cid);
  if (group && !get().me) sessionStorage.setItem('baithak.group', group);
  if (get().me) linkWhileSignedIn(code);
  else if (code) set({ inviteCode: code, auth: 'signup' });
});
api<{ join: string; mail?: boolean }>('info').then(({ join, mail }) => set({ joinOpen: join === 'open', mailOn: !!mail }), () => {});

/** Is browser mein likhe hue login se andar: safha khulne par, ya jab doosri tab mein login ho. */
let entering = false;
async function enter(code = '') {
  // Login kholne aur encryption ki file aane tak list ki request nikal chuki hoti hai.
  const early = session.any() ? api<FreshList>(listPath()) : null;
  early?.catch(() => {});
  if (!early || !await session.load()) {
    if (early) signOut(); // likha tha magar khula nahi: us ka adhoora saman bhi hatao
    return set({ phase: 'auth', auth: code ? 'signup' : 'login', inviteCode: code });
  }
  try {
    await crypt.ready;
    await start(early);
    linkWhileSignedIn(code);
    afterCrash();
  } catch (e) {
    if (codeOf(e) === 'signed_out') signOut();
    else {
      // Internet ya server band hai: login na hatayein, bas dobara koshish karte rahein.
      set({ phase: 'auth', auth: 'wait', waiting: `${errorText(e)} Trying again…` });
      const again = setInterval(() => start().then(() => clearInterval(again), (x: unknown) => {
        if (codeOf(x) === 'signed_out') { clearInterval(again); signOut(); }
      }), 4000);
    }
  }
}
watchLogin(() => {
  if (entering) return;
  entering = true;
  void enter().finally(() => { entering = false; });
});
await enter(invite);
