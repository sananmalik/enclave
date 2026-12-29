// Computer par keyboard ke raaste.
import { hasMouse, onPhone } from '../lib/motion';
import { emptyDraft, endEdit, get, patchDraft, set, useApp } from './store';
import { goBack, openChat } from './open';
import { chatList } from './select';
import { focusText } from './actions';
import { putDown, useCall } from './call';
import { covering } from './callplace';
import { closeSettings } from './settings';

const writing = (el: Element | null) => !!el?.matches('input, textarea, [contenteditable=true]');

/** Khirkiyon ke darmiyan teer ke button: usi simt mein sab se qareeb wali. */
function walk(from: HTMLElement, key: string) {
  const mid = (el: Element) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as const; };
  const [x, y] = mid(from);
  let best: HTMLElement | null = null;
  let least = Infinity;
  for (const el of document.querySelectorAll<HTMLElement>('#chats .row-chat')) {
    const [a, b] = mid(el);
    const [dx, dy] = [a - x, b - y];
    const [ahead, aside] = key === 'ArrowLeft' ? [-dx, dy] : key === 'ArrowRight' ? [dx, dy] : key === 'ArrowUp' ? [-dy, dx] : [dy, dx];
    const far = ahead + Math.abs(aside) * 2.5;
    if (ahead > 8 && far < least) [best, least] = [el, far];
  }
  best?.focus();
}

/** Escape hamesha aik hi qadam peeche. false: karne ko kuch nahi tha. */
function stepBack() {
  const s = get();
  if (covering()) { putDown(); return true; }
  if (s.recording) return false; // awaz ghalti se zaya na ho
  if (s.settings) { closeSettings(); return true; }
  const draft = s.current ? s.drafts.get(s.current) ?? emptyDraft : emptyDraft;
  if (s.emoji) set({ emoji: false });
  else if (s.picked) set({ picked: null });
  else if (s.current && draft.edit) endEdit(s.current);
  else if (s.current && draft.reply) patchDraft(s.current, { reply: null });
  else if (s.current && s.info) set({ info: null });
  else if (s.finding) set({ finding: false });
  else if (s.current) goBack();
  else return false;
  return true;
}

/** Phone ka back button: pehle khula emoji dabba ya chunao band, Stories/Wall se Chats, aur us ke baad hi app se bahar. Dialogs ka yeh kaam browser khud karta hai. */
interface Watcher { onclose: (() => void) | null; destroy(): void }
export function watchBack() {
  const Closer = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher;
  if (!Closer || hasMouse()) return;
  let on: Watcher | null = null;
  const step = () => {
    const s = get();
    if (!s.me || s.phase !== 'app' || s.locked) return null;
    if (covering()) return {};
    if (s.settings) return onPhone() ? null : { settings: null }; // phone par Settings asal dialog hai: us ka back browser khud karta hai
    if (s.current) return s.emoji ? { emoji: false } : s.picked ? { picked: null } : null;
    return s.finding ? { finding: false } : s.tab !== 'chats' ? { tab: 'chats' as const } : null;
  };
  const look = () => {
    const need = !!step();
    if (need && !on) {
      on = new Closer();
      on.onclose = () => { on = null; const next = step(); if (covering()) putDown(); else if (next) set(next); look(); };
    } else if (!need && on) { on.destroy(); on = null; }
  };
  useApp.subscribe(look);
  useCall.subscribe(look);
}

export function watchKeys() {
  addEventListener('keydown', (e) => {
    const s = get();
    if (!s.me || s.phase !== 'app' || e.isComposing || e.defaultPrevented) return;
    const at = document.activeElement as HTMLElement | null;
    const busy = document.querySelector('dialog:modal');
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyK') {
      e.preventDefault(); // browser ki apni talash na khule
      if (s.go || !busy) set({ go: !s.go });
      return;
    }
    if (busy) return;
    if (e.key === 'Escape') {
      if (stepBack()) e.preventDefault();
    } else if (s.settings) return; // peeche wali chat mein kuch na likha jaye
    else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const list = chatList({ ...s, current: null }, 'all', '');
      const next = list[list.findIndex((c) => c.id === s.current) + (e.key === 'ArrowDown' ? 1 : -1)];
      if (next) void openChat(next.id);
    } else if (e.key.startsWith('Arrow') && at?.matches('.row-chat')) {
      e.preventDefault();
      walk(at, e.key);
    } else if (e.key === 'ArrowDown' && (!s.current || at?.id === 'search') && (!writing(at) || at?.id === 'search')) {
      e.preventDefault();
      document.querySelector<HTMLElement>(at?.id === 'search' ? '#chats .rows .row-chat' : '#chats .row-chat')?.focus();
    } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && s.current && !covering() && !writing(at) && at?.tagName !== 'BUTTON') {
      focusText(); // likhna shuru karo, khana khud mil jata hai
    }
  });
}
