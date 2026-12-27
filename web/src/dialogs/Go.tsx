// Ctrl K: naam likho aur seedha us kamre mein. Neeche app ke baqi kaam bhi isi se chalte hain.
import { useMemo, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { openChat } from '../state/open';
import { chatList, contacts, peer, photoOf, titleOf } from '../state/select';
import { openSettings } from '../state/settings';
import { get, set, useApp } from '../state/store';
import { setSkin } from '../state/theme';
import { Avatar, Button, Icon, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

export function Go() {
  const open = useApp((s) => s.go);
  return <Dialog id="go" className="go" label="Go to" open={open} onClose={() => set({ go: false })}>{open && <Finder />}</Dialog>;
}

const ACTIONS: { name: string; icon: IconName; run(): void; when?(): boolean }[] = [
  { name: 'Add contact', icon: 'add', run: () => set({ add: true }) },
  { name: 'New group', icon: 'group', run: () => set({ group: { chat: null } }), when: () => contacts(get()).length > 0 },
  { name: 'Contacts', icon: 'book', run: () => set({ info: { view: 'contacts' } }) },
  { name: 'Contact requests', icon: 'inbox', run: () => set({ info: { view: 'requests' } }) },
  { name: 'Switch between light and dark', icon: 'sun', run: () => setSkin({ theme: document.documentElement.hasAttribute('data-dark') ? 'light' : 'dark' }) },
  { name: 'Set your mood', icon: 'smile', run: () => openSettings() },
  { name: 'Edit profile', icon: 'edit', run: () => openSettings('profile') },
  { name: 'Security', icon: 'shield', run: () => openSettings('security') },
  { name: 'Settings', icon: 'settings', run: () => openSettings() },
];
const WINDOWS = 6;

function Finder() {
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const { me, people, chats, front } = useApp();
  const word = text.trim().toLowerCase();
  const rooms = useMemo(() => chatList({ me, people, chats, front, current: null }, 'all', text).slice(0, WINDOWS), [me, people, chats, front, text]);
  const actions = ACTIONS.filter((a) => (a.when?.() ?? true) && (!word || a.name.toLowerCase().includes(word)));
  const count = rooms.length + actions.length;
  const pick = (i: number) => {
    const room = rooms[i];
    const action = actions[i - rooms.length];
    if (!room && !action) return;
    flushSync(() => set({ go: false })); // pehle band, taake focus agle kaam ko mile
    if (room) void openChat(room.id); else action!.run();
  };
  // Khirkiyan aik qataar mein hain aur kaam us ke neeche: upar neeche qataar badalta hai, daayein baayein agli khirki.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const inRooms = at < rooms.length;
    let next: number | null = null;
    if (e.key === 'ArrowDown') next = inRooms ? rooms.length : at + 1;
    else if (e.key === 'ArrowUp') next = inRooms ? null : at === rooms.length ? 0 : at - 1;
    else if (e.key === 'ArrowRight' && inRooms && !text) next = at + 1;
    else if (e.key === 'ArrowLeft' && inRooms && !text) next = at - 1;
    else if (e.key === 'Tab') next = (at + (e.shiftKey ? count - 1 : 1)) % Math.max(1, count);
    else if (e.key === 'Enter') { e.preventDefault(); return pick(at); }
    else return;
    e.preventDefault();
    if (next !== null && next >= 0 && next < count) setAt(next);
  };
  return (
    <>
      <input id="go-text" type="search" placeholder="Who or what?" aria-label="Go to a chat or an action" autoComplete="off" autoFocus value={text}
        role="combobox" aria-expanded aria-controls="go-list" aria-activedescendant={count ? `go-${at}` : undefined}
        onChange={(e) => { setText(e.target.value); setAt(0); }} onKeyDown={onKeyDown} />
      <div id="go-list" role="listbox" aria-label="Results">
        {rooms.length > 0 && (
          <div className="go-rooms">
            {rooms.map((c, i) => {
              const s = { me, people };
              return (
                <Button key={c.id} id={`go-${i}`} role="option" tabIndex={-1} aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => pick(i)}>
                  <Avatar photo={photoOf(s, c)} seed={c.id} face={peer(s, c)?.username} group={c.kind === 'group'} asleep={c.kind === 'direct' && !peer(s, c)?.online} className={peer(s, c)?.online ? 'online' : ''} />
                  <span className="cut">{titleOf(s, c)}</span>
                </Button>
              );
            })}
          </div>
        )}
        {actions.length > 0 && (
          <div className="go-actions">
            {actions.map((a, n) => {
              const i = rooms.length + n;
              return <Button key={a.name} id={`go-${i}`} role="option" tabIndex={-1} aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => pick(i)}><Icon name={a.icon} />{a.name}</Button>;
            })}
          </div>
        )}
        {!count && <p className="empty">Nothing matches “{text.trim()}”.</p>}
      </div>
      <p className="go-keys">
        <span><kbd>Enter</kbd> open</span><span><kbd>Alt</kbd> <kbd>↑</kbd> <kbd>↓</kbd> next chat</span>
        <span><kbd>Esc</kbd> step back</span><span><kbd>↑</kbd> edit your last message</span><span><kbd>Ctrl</kbd> <kbd>B</kbd> bold</span>
      </p>
    </>
  );
}
