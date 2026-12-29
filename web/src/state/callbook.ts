// Calls ka safha khule to is hafte ke messages mangwana: calls ke nishan unhi mein hain, aur server nahi jaanta ke kaun sa message call hai.
import { callsOf, weekFrom } from '../lib/talks';
import type { Chat } from '../types';
import { isOwn } from './select';
import { get, myself } from './store';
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
