// Almari: aik dafa utri hui photo, video, awaz ya file device par, taake dobara foran khule aur data na lage.
// Bilkul waise hi lock hoti hai jaise server par: chabi sirf message ke andar hai, is liye message ke baghair yeh be-kaar hai.
// Sab kuch pate (URL) mein likha hai, alag fehrist nahi: do tabs ek dosre ki likhai nahi mitate.
import type { FileInfo } from '../types';

const NAME = 'enclave-files';
const AT = '/local/file/';
export const MOST = 200 * 1024 * 1024; // is se zyada ho to sab se purani khud nikal jati hain
const COUNT = 2000;
const REFRESH = 3 * 86_400_000; // istemal hoti rahe to itne din baad dobara "nayi" ginti jati hai

export interface Owner { chat: string; id: number; ends: number } // ends 0: khud khatam nahi hoti
export interface Kept extends Owner { size: number; at: number }
export const pathOf = (file: string, k: Kept) => `${AT}${file}?${new URLSearchParams({ c: k.chat, m: String(k.id), e: String(k.ends), s: String(k.size), t: String(k.at) })}`;
export function readPath(url: string): [file: string, kept: Kept] | null {
  const { pathname, searchParams: q } = new URL(url, 'http://x');
  const n = (k: string) => Number(q.get(k) ?? NaN);
  const kept = { chat: q.get('c') ?? '', id: n('m'), ends: n('e'), size: n('s'), at: n('t') };
  return pathname.startsWith(AT) && kept.chat && [kept.id, kept.ends, kept.size, kept.at].every(Number.isFinite) ? [pathname.slice(AT.length), kept] : null;
}
/** Kaun si nikaalni hain taake nayi ki jagah bane: purani pehle. */
export function crowded(all: ReadonlyMap<string, Kept>, coming: number, most = MOST, count = COUNT) {
  let bytes = coming;
  for (const k of all.values()) bytes += k.size;
  let left = all.size + 1;
  const out: string[] = [];
  for (const [file, k] of [...all].sort((a, b) => a[1].at - b[1].at)) {
    if (bytes <= most && left <= count) break;
    out.push(file);
    bytes -= k.size;
    left--;
  }
  return out;
}

let store: Cache | null = null; // null: band (login nahi, ya browser mein yeh jagah hi nahi)
const all = new Map<string, Kept>();
export async function openShelf() {
  if (store || typeof caches === 'undefined') return;
  try {
    const opened = await caches.open(NAME);
    const now = Date.now();
    for (const r of await opened.keys()) {
      const found = readPath(r.url);
      if (!found || (found[1].ends && found[1].ends <= now)) void opened.delete(r); else all.set(...found);
    }
    store = opened;
  } catch { /* private window */ }
}
/** Log out: poori almari khatam. shared na ho to sirf is tab ki yaad se: almari ab doosri tab ke login ki hai. */
export function closeShelf(shared: boolean) {
  store = null;
  all.clear();
  waiting = 0;
  if (shared && typeof caches !== 'undefined') caches.delete(NAME).catch(() => {});
}

// Kaun si file kis message ki hai. Sirf yehi rakhi jati hain: view-once, stories aur wall ka yahan zikr hi nahi hota.
const owners = new WeakMap<FileInfo, Owner>();
export const ownFile = (file: FileInfo, owner: Owner) => { owners.set(file, owner); };
export const ownerOf = (file: FileInfo) => owners.get(file);

export const isKept = (file: string) => all.has(file);
function remove(file: string) {
  const k = all.get(file);
  all.delete(file);
  if (k) void store?.delete(pathOf(file, k)).catch(() => {});
}
export async function take(file: string): Promise<Uint8Array | null> {
  const k = all.get(file);
  if (!k || !store) return null;
  if (k.ends && k.ends <= Date.now()) { remove(file); return null; }
  try {
    const hit = await store.match(pathOf(file, k));
    if (hit) return new Uint8Array(await hit.arrayBuffer());
  } catch { /* neeche */ }
  all.delete(file); // browser ne ya doosri tab ne nikaal di
  return null;
}
export const spoiled = remove;

const quiet = () => new Promise<void>((go) => { if ('requestIdleCallback' in window) requestIdleCallback(() => go(), { timeout: 4000 }); else setTimeout(go, 400); });
let line: Promise<unknown> = Promise.resolve();
/** Ab tak ka saara likhna poora hone par. */
export const written = () => line;
let waiting = 0; // likhne ke intezar mein kitne bytes yaad mein hain
/** Fursat mein, aik aik kar ke: likhna kabhi scroll ya harkat ke raste mein nahi aata. */
export function keepFile(file: string, data: Uint8Array, owner: Owner) {
  if (!store || all.has(file) || data.length > MOST / 4 || waiting > 60_000_000) return;
  waiting += data.length;
  line = line.then(quiet).then(async () => {
    const mine = store;
    if (!mine || all.has(file) || dead.has(`${owner.chat} ${owner.id}`)) return;
    const kept: Kept = { ...owner, size: data.length, at: Date.now() };
    for (const old of crowded(all, data.length)) remove(old);
    await mine.put(pathOf(file, kept), new Response(data as BufferSource));
    if (store !== mine) return void await caches.delete(NAME); // isi dauran log out
    if (dead.has(`${owner.chat} ${owner.id}`)) return void await mine.delete(pathOf(file, kept)); // isi dauran message mit gaya
    all.set(file, kept);
  }).catch(() => { // device bhar gaya: jagah khaali karo, app chalti rahe
    for (const old of [...all].sort((a, b) => a[1].at - b[1].at).slice(0, Math.ceil(all.size / 4))) remove(old[0]);
  }).finally(() => { waiting = Math.max(0, waiting - data.length); });
}
/** Jo dobara dobara dekhi jaye woh purani ho kar na nikle. */
export function usedFile(file: string, data: Uint8Array) {
  const k = all.get(file);
  if (!k || Date.now() - k.at < REFRESH) return;
  remove(file);
  keepFile(file, data, k);
}

const dead = new Set<string>(); // is dafa mite hue: raste mein aati file baad mein na rakhi jaye
const hearers: ((chat: string, ids: readonly number[]) => void)[] = [];
/** Message mite to khabar: mitane ke saare raste yahin se guzarte hain. */
export const onDropped = (fn: (typeof hearers)[number]) => { hearers.push(fn); };
export function dropMessages(chat: string, ids: readonly number[]) {
  for (const id of ids) dead.add(`${chat} ${id}`);
  for (const fn of hearers) fn(chat, ids);
  for (const [file, k] of all) if (k.chat === chat && ids.includes(k.id)) remove(file);
}
/** Server ka taaza safha: us ke hisse ki jo file us mein nahi, us ka message mit chuka hai. */
export function dropMissing(chat: string, from: number, to: number, alive: ReadonlySet<number>) {
  for (const [file, k] of all) if (k.chat === chat && k.id >= from && k.id <= to && !alive.has(k.id)) remove(file);
}
export const dropChat = (chat: string) => dropMissing(chat, 0, Infinity, new Set());
export function onlyChats(chats: ReadonlySet<string>) {
  for (const [file, k] of all) if (!chats.has(k.chat)) remove(file);
}
/** chat na ho to poori almari. */
export const shelfSize = (chat?: string) => {
  let files = 0, bytes = 0;
  for (const k of all.values()) if (!chat || k.chat === chat) { files++; bytes += k.size; }
  return { files, bytes };
};
export const emptyShelf = () => { for (const file of [...all.keys()]) remove(file); };
