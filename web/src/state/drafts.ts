// Aadha likha hua message safha dobara khulne par bhi rahe (update, ya phone par kisi app se Share). Meri key se lock, sirf isi tab mein.
import * as crypt from '../lib/crypto';
import type { Sealed } from '../types';
import { get, patchDraft } from './store';

const KEY = 'enclave.drafts';
export const forgetDrafts = () => sessionStorage.removeItem(KEY);
export function keepDrafts() {
  const { me, drafts } = get();
  if (!me) return;
  const list = [...drafts].flatMap(([chat, d]) => { const text = d.edit ? d.before ?? '' : d.text; return text.trim() ? [[chat, text]] : []; });
  if (!list.length) return forgetDrafts();
  const { cid, box, keys } = crypt.seal({ kind: 'drafts', list }, { from: me.username, chat: 'drafts', cid: crypt.randomId() }, [{ username: me.username, shared: me.self }]);
  try { sessionStorage.setItem(KEY, JSON.stringify({ cid, box, key: keys[me.username] })); } catch { /* jagah nahi */ }
}
export function restoreDrafts() {
  const text = sessionStorage.getItem(KEY);
  const { me, chats } = get();
  if (!text || !me) return;
  forgetDrafts();
  const inside = crypt.unseal(JSON.parse(text) as Sealed, { from: me.username, chat: 'drafts' }, me.self);
  for (const [chat, words] of (inside?.list ?? []) as [string, string][]) if (chats.has(chat) && !get().drafts.get(chat)?.text) patchDraft(chat, { text: words });
}
