// Calls ka safha khule to is hafte ke messages mangwana: calls ke nishan unhi mein hain, aur server nahi jaanta ke kaun sa message call hai.
import { shortName } from '../lib/format';
import { toast } from '../lib/motion';
import { api, errorText } from '../lib/net';
import { callsOf, weekFrom } from '../lib/talks';
import type { Chat } from '../types';
import { isOwn, titleOf } from './select';
import { ask, dropIds, get, myself } from './store';
import { holdingEvents, loadChat, loadOlder, showKept } from './sync';

const PAGES = 6; // har chat ke zyada se zyada itne safhe
const LANES = 3; // aik waqt mein itni chats
const oldest = (chat: Chat) => Math.min(...[...chat.items.values()].filter((i) => i.id).map((i) => i.ts));
let going: Promise<void> | null = null;

async function fill(id: string, from: number) {
  const chat = () => get().chats.get(id);
  await showKept(id); // device par jo hai woh foran
  if (!chat()?.loaded) await holdingEvents(() => loadChat(id));
  for (let n = 0; n < PAGES && get().me && chat()?.more && oldest(chat()!) >= from; n++) await loadOlder(id);
}
export function loadWeek() {
  return going ??= (async () => {
    const from = weekFrom(Date.now());
    const list = [...get().chats.values()].filter((c) => c.kind === 'direct' && !isOwn(c.id) && (c.last?.ts ?? 0) >= from).sort((a, b) => b.last!.ts - a.last!.ts).map((c) => c.id);
    await Promise.all(Array.from({ length: LANES }, async () => {
      for (let id = list.shift(); id && get().me; id = list.shift()) await fill(id, from).catch(() => { list.length = 0; }); // internet nahi: jo device par hai wohi
    }));
  })().finally(() => { going = null; });
}

/** Aik dost ki purani calls: peeche ke safhe, jab tak itni aur calls na mil jayein ya chat khatam ho. */
export async function loadCalls(id: string, more: number, pages: number) {
  const chat = () => get().chats.get(id);
  const count = () => { const c = chat(); return c ? callsOf(c, myself().username).length : 0; };
  await showKept(id);
  if (!chat()?.loaded) await holdingEvents(() => loadChat(id));
  const had = count();
  for (let n = 0; n < pages && get().me && chat()?.more && count() - had < more; n++) await loadOlder(id);
}

// ---------- mitana ----------
// Call chat ka aik message hai, is liye mitana bhi wohi "sirf mere liye" wala mitana hai: chat se bhi, mere har device se bhi. Dost ke paas rehti hai.
const PART = 100; // server aik dafa mein itne leta hai
const whose = (id: string) => shortName(titleOf(get(), get().chats.get(id)!));
async function drop(id: string, cids: readonly string[]) {
  const ids = cids.flatMap((cid) => get().chats.get(id)?.items.get(cid)?.id ?? []);
  for (let i = 0; i < ids.length; i += PART) {
    const part = ids.slice(i, i + PART);
    await api('hide', { ids: part });
    dropIds(id, part);
  }
}
export async function deleteCall(id: string, cid: string) {
  if (!await ask(`It also disappears from your chat, on all your devices. ${whose(id)} still has it.`, 'Delete', true, 'Delete this call?')) return;
  await drop(id, [cid]).catch((e: unknown) => toast(errorText(e)));
}
/** Is dost ke sath sab calls. Server nahi jaanta kaun sa message call hai, is liye pehle poori chat dekhte hain. */
export async function clearCalls(id: string, start: () => void) {
  if (!await ask(`All your calls with ${whose(id)} are deleted, also from your chat, on all your devices. Messages stay. ${whose(id)} still has the calls.`, 'Clear', true, 'Clear call history?')) return;
  start();
  const chat = () => get().chats.get(id);
  try {
    if (!chat()?.loaded) await holdingEvents(() => loadChat(id));
    while (get().me && chat()?.more) {
      const from = oldest(chat()!);
      await loadOlder(id);
      if (chat()?.more && oldest(chat()!) >= from) break; // aage nahi barha
    }
    if (chat()) await drop(id, callsOf(chat()!, myself().username).map((c) => c.cid));
  } catch (e) { if (get().me) toast(errorText(e)); }
}
