// Aik chat ki photos, files aur links: safha safha mangwana, chunna aur mitana. Khulne par hi kuch aata hai, band hote hi yaad se nikal jata hai.
import { create } from 'zustand';
import { linksOf, type Filed, type Order } from '../lib/library';
import { api, codeOf, errorText } from '../lib/net';
import { dropMessages, onDropped, spoiled } from '../lib/shelf';
import type { Item, RawMessage } from '../types';
import { readMessage } from './read';
import { firstSaved } from './select';
import { dropIds, get, myself, set } from './store';

const LOOK = 20; // links: itne safhe khali nikal jayein to ruk kar poochte hain

interface Library {
  chat: string | null;
  start: number;  // khulte waqt ka aakhri message: is ke baad wale khuli chat se khud aate hain
  order: Order;
  files: readonly Filed[]; more: boolean; busy: boolean; failed: string;
  old: readonly Item[]; oldMore: boolean; oldBusy: boolean; oldFailed: string; empty: number; // links ke liye purane messages
  picked: ReadonlyMap<string, Filed> | null; // null: chun nahi rahe
}
const fresh = { files: [], more: true, busy: false, failed: '' };
const none: Library = { chat: null, start: 0, order: 'new', ...fresh, old: [], oldMore: true, oldBusy: false, oldFailed: '', empty: 0, picked: null };
export const useLibrary = create<Library>()(() => none);
const now = useLibrary.getState;
const put = useLibrary.setState;

let turn = 0; // naya safha khula ya tarteeb badli: purane jawab be-kaar
export function openLibrary(chat: string) {
  turn++;
  put({ ...none, chat, start: get().chats.get(chat)?.last?.id ?? 0 });
  void loadUsage();
}
export function shutLibrary(chat: string) {
  if (now().chat !== chat) return;
  turn++;
  put(none);
}
export function setOrder(order: Order) {
  if (now().order === order) return;
  turn++;
  put({ order, ...fresh });
}

export async function loadFiles() {
  const { chat, order, files, more, busy } = now();
  if (!chat || busy || !more) return;
  const mine = turn;
  put({ busy: true, failed: '' });
  const last = files.at(-1);
  try {
    const data = await api<{ files: { size: number; message: RawMessage }[]; more: boolean }>(`files?chat=${encodeURIComponent(chat)}${order === 'size' ? '&sort=size' : ''}${last ? `&before=${last.item.id}&size=${last.size}` : ''}`);
    if (mine !== turn || !get().me) return;
    const eyes = { me: myself(), people: get().people };
    put((s) => ({ busy: false, more: data.more, files: [...s.files, ...data.files.map((f) => ({ size: f.size, item: readMessage(eyes, f.message) }))] }));
  } catch (e) { if (mine === turn) put({ busy: false, failed: errorText(e) }); }
}
/** "Select all" se pehle: jo abhi nahi aayin woh bhi. */
export async function loadEvery() {
  const mine = turn;
  while (mine === turn && now().more && !now().failed) {
    if (now().busy) await new Promise((r) => { setTimeout(r, 60); }); else await loadFiles();
  }
  return mine === turn && !now().failed;
}

/** Links lock shuda likhai ke andar hain: server dhoond nahi sakta, is liye purane messages yahan khol kar dekhte hain. */
export async function loadLinks() {
  const { chat: id, old, oldMore, oldBusy } = now();
  const chat = id && get().chats.get(id);
  if (!chat || oldBusy || !oldMore) return;
  const from = old.at(-1)?.id ?? (chat.loaded ? firstSaved(chat)?.id : undefined);
  if (!old.length && chat.loaded && !chat.more) return put({ oldMore: false });
  const mine = turn;
  put({ oldBusy: true, oldFailed: '' });
  try {
    const data = await api<{ messages: RawMessage[]; more: boolean }>(`messages?chat=${encodeURIComponent(id)}${from ? `&before=${from}` : ''}`);
    if (mine !== turn || !get().me) return;
    const eyes = { me: myself(), people: get().people };
    const items = data.messages.map((m) => readMessage(eyes, m)).reverse();
    const found = items.some((i) => linksOf(i, location.origin).length);
    put((s) => ({ oldBusy: false, oldMore: data.more, old: [...s.old, ...items], empty: found ? 0 : s.empty + 1 }));
  } catch (e) { if (mine === turn) put({ oldBusy: false, oldFailed: errorText(e) }); }
}
export const tired = (s: Library) => s.empty >= LOOK;
export const lookFurther = () => put({ empty: 0 });

// ---------- jagah ----------
export interface Use { chat: string; files: number; bytes: number; mine: number }
export const useUsage = create<{ chats: readonly Use[] | null; used: number; most: number }>()(() => ({ chats: null, used: 0, most: 0 }));
let asking = false;
let again = false;
/** Kayi tabdeeliyan aik sath hon to bhi server se aik waqt mein aik hi dafa poochte hain. */
export async function loadUsage() {
  if (asking) { again = true; return; }
  asking = true;
  try {
    const data = await api<{ chats: Use[]; used: number; most: number }>('storage');
    if (get().me) useUsage.setState(data);
  } catch { /* ginti na aaye to safha us ke baghair chalta hai */ } finally {
    asking = false;
    if (again) { again = false; void loadUsage(); }
  }
}
export const forgetUsage = () => { turn++; put(none); useUsage.setState({ chats: null, used: 0, most: 0 }); };

let later: ReturnType<typeof setTimeout> | undefined;
export const usageSoon = () => { clearTimeout(later); later = setTimeout(() => { if (get().me) void loadUsage(); }, 400); };
// Kahin se bhi mite (yahan, chat mein, ya doosre phone par): khule safhe se foran hatao.
onDropped((chat, ids) => {
  if (now().chat !== chat) return;
  const gone = new Set(ids);
  const stays = (i: Item) => !gone.has(i.id!);
  put((s) => {
    const picked = s.picked && new Map([...s.picked].filter(([, f]) => stays(f.item)));
    // old ki aakhri qataar agle safhe ka nishan hai: links hata kar rehne do.
    return { files: s.files.filter((f) => stays(f.item)), old: s.old.map((i) => (stays(i) ? i : { ...i, content: null })), picked: s.picked?.size && !picked?.size ? null : picked };
  });
  usageSoon();
});

// ---------- chunna ----------
export const startChoosing = (first?: Filed) => put({ picked: new Map(first ? [[first.item.cid, first]] : []) });
export const stopChoosing = () => put({ picked: null });
export function toggleChoice(f: Filed) {
  const picked = new Map(now().picked ?? []);
  if (!picked.delete(f.item.cid)) picked.set(f.item.cid, f);
  put({ picked });
}
export const chooseAll = (list: readonly Filed[]) => put({ picked: new Map(list.map((f) => [f.item.cid, f])) });

/** Escape, phone ka back, ya khiskana: pehle chunao band, phir pichhla safha. */
export function leaveLibrary() {
  if (now().picked) return stopChoosing();
  set((s) => ({ info: s.info?.view === 'library' && !s.info.root ? { view: 'chat', chat: s.info.chat } : null }));
}

// ---------- mitana ----------
export const isMine = (f: Filed) => f.item.from === myself().username;
/** Sab ke liye sirf apni bheji hui: server par bhi jagah khaali hoti hai. Mere liye: bas mujhe nahi dikhti. Jo likhai sath thi woh bhi jati hai. */
export async function removeFiles(chat: string, list: readonly Filed[], everyone: boolean, step: (done: number) => void) {
  const ids = list.filter((f) => !everyone || isMine(f)).map((f) => f.item.id!);
  let done = 0;
  if (!everyone) {
    for (let i = 0; i < ids.length; i += 100) {
      const part = ids.slice(i, i + 100);
      await api('hide', { ids: part });
      dropIds(chat, part);
      step(done += part.length);
    }
    return done;
  }
  const left = [...ids];
  let stop: unknown = null;
  const next = async () => { // chaar aik sath: door ke server par aik aik kar ke bohat der lagti hai
    for (let id = left.shift(); id && !stop; id = left.shift()) {
      try { await api('delete', { id }); } catch (e) { if (codeOf(e) !== 'no_message') { stop = e; return; } }
      dropMessages(chat, [id]);
      step(++done);
    }
  };
  await Promise.all([next(), next(), next(), next()]);
  if (stop) throw stop;
  return done;
}
/** Chat mein rehti hain, sirf is device ki nakal jati hai. */
export const freeDevice = (list: readonly Filed[]) => { for (const f of list) spoiled(f.item.content!.file!.id!); };
