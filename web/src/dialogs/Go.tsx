// Ctrl K: naam likho aur seedha us kamre mein. Neeche app ke baqi kaam bhi isi se chalte hain.
import { useMemo, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { shortNames } from '../lib/format';
import { openChat } from '../state/open';
import { chatList, contacts, faceOf, isAsleep, peer, photoOf, titleOf } from '../state/select';
import { openSettings } from '../state/settings';
import { get, set, useApp } from '../state/store';
import { setSkin } from '../state/theme';
import { Avatar, Button, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { Inside } from '../ui/Set';
import { Field } from '../ui/Win';

export function Go() {
  const open = useApp((s) => s.go);
  return <Dialog id="go" className="win go" label="Go to" open={open} onClose={() => set({ go: false })}>{open && <Finder />}</Dialog>;
}

interface Action { name: string; icon: IconName; tone: number; run(): void; when?(): boolean; also?: string } // also: aur kin lafzon se milta hai
const ACTIONS: Action[] = [
  { name: 'Add contact', icon: 'add', tone: 220, run: () => set({ add: true }) },
  { name: 'New group', icon: 'group', tone: 145, run: () => set({ group: { chat: null } }), when: () => contacts(get()).length > 0 },
  { name: 'Contacts', icon: 'book', tone: 255, run: () => set({ info: { view: 'contacts' } }) },
  { name: 'Contact requests', icon: 'inbox', tone: 185, run: () => set({ info: { view: 'requests' } }) },
  { name: 'Set your mood', icon: 'smile', tone: 60, run: () => openSettings() },
  { name: 'Light or dark', icon: 'sun', tone: 40, also: 'switch between light and dark theme', run: () => setSkin({ theme: document.documentElement.hasAttribute('data-dark') ? 'light' : 'dark' }) },
  { name: 'Edit profile', icon: 'edit', tone: 350, run: () => openSettings('profile') },
  { name: 'Settings', icon: 'settings', tone: 255, run: () => openSettings() },
  { name: 'Security', icon: 'shield', tone: 155, run: () => openSettings('security') },
];
const WINDOWS = 6;
const ACROSS = 2; // kaam do khanon ki qataaron mein

function Finder() {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const { me, people, chats, front } = useApp();
  const word = text.trim().toLowerCase();
  const rooms = useMemo(() => chatList({ me, people, chats, front, current: null }, 'all', text).slice(0, WINDOWS), [me, people, chats, front, text]);
  const actions = ACTIONS.filter((a) => (a.when?.() ?? true) && (!word || `${a.name} ${a.also ?? ''}`.toLowerCase().includes(word)));
  const names = shortNames(rooms.map((c) => ({ name: titleOf({ me, people }, c), person: c.kind === 'direct' })));
  const count = rooms.length + actions.length;
  const pick = (i: number) => {
    const room = rooms[i];
    const action = actions[i - rooms.length];
    if (!room && !action) return;
    flushSync(() => set({ go: false })); // pehle band, taake focus agle kaam ko mile
    if (room) void openChat(room.id); else action!.run();
  };
  // Chehre aik qataar mein, kaam neeche do khanon mein: upar neeche qataar badalta hai, daayein baayein sath wala.
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    const n = at - rooms.length; // kaamon mein kaun sa
    const input = e.currentTarget;
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = n < 0 ? rooms.length : at + ACROSS < count ? at + ACROSS : count - 1;
    else if (e.key === 'ArrowUp') next = n < 0 ? null : n < ACROSS ? (rooms.length ? 0 : null) : at - ACROSS;
    else if (e.key === 'ArrowRight' && input.selectionStart === text.length && (n < 0 ? at + 1 < rooms.length : n % ACROSS === 0)) next = at + 1;
    else if (e.key === 'ArrowLeft' && (n < 0 ? at > 0 : n % ACROSS === 1)) next = at - 1;
    else if (e.key === 'Tab') next = (at + (e.shiftKey ? count - 1 : 1)) % Math.max(1, count);
    else if (e.key === 'Enter') { e.preventDefault(); return pick(at); }
    else return;
    e.preventDefault();
    if (next !== null && next >= 0 && next < count) setAt(next);
  };
  return (
    <>
      <Field id="go-text" type="search" icon="search" placeholder="Who or what?" aria-label="Go to a chat or an action" autoFocus value={text}
        role="combobox" aria-expanded aria-controls="go-list" aria-activedescendant={count ? `go-${at}` : undefined}
        onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={onKeyDown} />
      <div id="go-list" role="listbox" aria-label="Results">
        {rooms.length > 0 && (
          <div role="group" aria-labelledby="go-chats"><p id="go-chats" className="w-label">Chats</p>
            <div className="w-faces go-rooms">{rooms.map((c, i) => {
              const s = { me, people };
              return (
                <Button key={c.id} id={`go-${i}`} role="option" tabIndex={-1} aria-label={titleOf(s, c)} aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => pick(i)}>
                  <Avatar photo={photoOf(s, c)} seed={c.id} face={faceOf(s, c)} group={c.kind === 'group'} asleep={isAsleep(s, c)} className={peer(s, c)?.online ? 'online' : ''} />
                  <span className="cut" dir="auto">{names[i]}</span>
                </Button>
              );
            })}</div></div>
        )}
        {actions.length > 0 && (
          <div role="group" aria-labelledby="go-do"><p id="go-do" className="w-label">Do something</p>
            <div className="go-actions">{actions.map((a, n) => {
              const i = rooms.length + n;
              return <Button key={a.name} id={`go-${i}`} className="opt" role="option" tabIndex={-1} aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => pick(i)}><Inside icon={a.icon} tone={a.tone}>{a.name}</Inside></Button>;
            })}</div></div>
        )}
        {!count && <p className="empty">Nothing matches “{text.trim()}”.</p>}
      </div>
    </>
  );
}
