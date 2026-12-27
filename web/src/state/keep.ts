// Is device par rakhi hui cheezein: chats ki list, aur haal ki chats ke aakhri messages. App isi se foran khulti hai, internet ke baghair bhi.
// Sab kuch waise hi lock hota hai jaise server par. Log out par mit jata hai.
import type { Chat, FreshList, MeResponse, RawMessage } from '../types';
import { merge } from './delta';
import { get } from './store';

const NAME = 'enclave-data';
const KEY = '/local/me';
const PAGE = '/local/chat/';
const TOKEN = 'enclave.token'; // app khulte hi pehli request isi se jati hai, list parhne se pehle
const MOST = 50;  // har chat ke kitne messages
const CHATS = 40; // kitni chats
let list: MeResponse | null = null;
let before: MeResponse | null = null; // is se pichhli: do requests ek sath nikli hon to doosri ka jawab isi se milta hai
let listNew = false;
let timer = 0;

// Saara likhna parhna ek qataar mein: warna purana safha naye ke baad likha ja sakta hai.
let queue: Promise<unknown> = Promise.resolve();
export function inLine<T>(work: (store: Cache) => Promise<T>): Promise<T> {
  const job = queue.then(async () => {
    if (!get().me) throw new Error('signed out');
    try {
      return await work(await caches.open(NAME));
    } finally { // kaam ghalat ho jaye tab bhi
      if (!get().me) await caches.delete(NAME); // isi dauran log out ho gaya
    }
  });
  queue = job.catch(() => {});
  return job;
}

const pages = new Map<string, RawMessage[]>(); // jo abhi likhne hain
async function write(store: Cache) {
  clearTimeout(timer);
  timer = 0;
  const waiting = [...pages];
  pages.clear();
  for (const [id, page] of waiting) {
    const at = PAGE + encodeURIComponent(id);
    await store.delete(at); // dobara likha hua aakhir mein aata hai, is liye sab se purana hamesha shuru mein
    await store.put(at, new Response(JSON.stringify(page)));
  }
  if (waiting.length) {
    const kept = (await store.keys()).filter((r) => new URL(r.url).pathname.startsWith(PAGE));
    for (const old of kept.slice(0, Math.max(0, kept.length - CHATS))) await store.delete(old);
  }
  // List sab se aakhir mein: us ka nishan kehta hai ke is se pehle ki har tabdeeli safhon par lag chuki.
  if (!list || !listNew) return;
  listNew = false;
  const { token } = list;
  await store.put(KEY, new Response(JSON.stringify(list)));
  if (token && get().me) localStorage.setItem(TOKEN, token);
}
const save = () => { void inLine(write).catch(() => {}); };
const later = () => { timer ||= window.setTimeout(save, 1500); };
if (typeof window !== 'undefined') addEventListener('pagehide', () => { if (timer) save(); });

/** gone, self: yeh app mitaye hue messages ki jagah aur apni chat dikhana janti hai. */
export const WHOLE = 'me?gone=1&self=1';
/** Server se kya mangna hai: sirf woh jo is nishan ke baad badla. */
export function listPath() {
  const token = list ? list.token : localStorage.getItem(TOKEN);
  return token ? `${WHOLE}&since=${encodeURIComponent(token)}` : WHOLE;
}
export const wholeList = (fresh: FreshList) => merge(list, fresh) ?? merge(before, fresh);
export function keepList(data: MeResponse, changed: ReadonlySet<string>) {
  before = list;
  list = data;
  listNew = true;
  if (changed.size) {
    void inLine(async (store) => {
      for (const id of changed) { pages.delete(id); await store.delete(PAGE + encodeURIComponent(id)); }
    }).catch(() => {});
  }
  later();
}
/** Live aane wali baat bhi isi list mein, warna agli dafa app purani khabar se khulti. */
export function keepNews({ id, kind, members, unread }: Chat, last?: RawMessage) {
  if (!list) return;
  const known = list.chats.find((c) => c.id === id);
  if (!known && (kind !== 'direct' || !last)) return; // naye group ki poori maloomat server ki agli list mein aati hai
  const now = { ...(known ?? { id, kind, members: [...members.values()], last: null }), ...(last && { last }), unread };
  list = { ...list, chats: [...list.chats.filter((c) => c !== known), now] };
  listNew = true;
  later();
}
export async function keptList(username: string): Promise<MeResponse | null> {
  try {
    const data = await (await (await caches.open(NAME)).match(KEY))?.json() as MeResponse | undefined;
    if (data?.me.username !== username) return null;
    list ??= data;
    return { ...data, members: data.members.map((m) => ({ ...m, online: false })) }; // kaun online hai yeh purani list nahi bata sakti
  } catch { return null; }
}

// ---------- har chat ke aakhri messages ----------
const read = async (store: Cache, id: string) => pages.get(id) ?? await (await store.match(PAGE + encodeURIComponent(id)))?.json() as RawMessage[] | undefined;
export function keepPage(id: string, messages: RawMessage[]) {
  void inLine(async () => { pages.set(id, messages.slice(-MOST)); later(); }).catch(() => {});
}
/** Live khabar rakhe hue safhe par bhi: mitaya hua message device par bhi na rahe. */
export function changePage(id: string, change: (page: RawMessage[]) => RawMessage[]) {
  void inLine(async (store) => {
    const page = await read(store, id);
    if (!page) return;
    pages.set(id, change(page).slice(-MOST));
    later();
  }).catch(() => {});
}
export const addToPage = (raw: RawMessage) => changePage(raw.chat, (page) => [...page.filter((m) => m.id !== raw.id), raw].sort((a, b) => a.id - b.id));
export const updateInPage = (raw: RawMessage) => changePage(raw.chat, (page) => page.map((m) => (m.id === raw.id ? raw : m)));
export const dropFromPage = (id: string, ids: readonly number[]) => changePage(id, (page) => page.filter((m) => !ids.includes(m.id)));
/** Jin ki muddat poori ho chuki woh offline bhi nahi dikhte. */
export const stillThere = (page: RawMessage[], ttlDays: number, now = Date.now()) =>
  page.filter((m) => !(m.expires && m.expires <= now) && !(ttlDays && m.ts < now - ttlDays * 86_400_000));
export const keptPage = (id: string): Promise<RawMessage[]> => inLine(async (store) => stillThere(await read(store, id) ?? [], get().server.ttlDays)).catch(() => []);

const kept = async (store: Cache) => (await store.keys()).filter((r) => new URL(r.url).pathname.startsWith(PAGE));
/** Settings > Storage: kitni chats is device par rakhi hain aur kitni jagah leti hain. */
export const keptSize = () => inLine(async (store) => {
  const all = await kept(store);
  const sizes = await Promise.all(all.map(async (r) => (await (await store.match(r))?.blob())?.size ?? 0));
  return { chats: all.length, bytes: sizes.reduce((a, b) => a + b, 0) };
});
/** Sirf rakhi hui chats. Jo message abhi bheja nahi gaya (unsent.ts) woh yahin rehta hai. */
export const dropPages = () => inLine(async (store) => {
  pages.clear();
  for (const r of await kept(store)) await store.delete(r);
});

/** shared: is device par rakhi hui bhi, sirf is tab ki nahi. */
export const forgetList = (shared: boolean) => {
  list = before = null;
  listNew = false;
  pages.clear();
  clearTimeout(timer);
  timer = 0;
  if (!shared) return;
  localStorage.removeItem(TOKEN);
  window.caches?.delete(NAME).catch(() => {});
};
