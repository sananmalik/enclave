// Is browser ka login. Chabi (secretKey) disk par kabhi khuli nahi likhi jati: AES-GCM se band, aur us taale ki chabi IndexedDB mein aisi rakhi hai
// ke browser us se kaam leta hai magar kisi ko, is page ke code ko bhi, bahar nahi deta. Khuli chabi sirf is tab ki memory mein.
import * as crypt from './crypto';

/** guest: login par kaha ke yeh mera device nahi, log out par kuch nahi rakhna. kept: is login mein chabi "mera device" ke liye rakhi ja chuki (mine.ts). */
export interface Session { username: string; secretKey: string; guest?: true; kept?: true }
/** id: account ki public key. Is se doosri tab pehchanti hai ke yeh wohi login hai. box na ho: is browser mein taala rakhne ki jagah nahi, reload par dobara login. */
interface Entry { id: string; username: string; guest?: true; kept?: true; box?: string }
const PLACE = 'baithak.session';
/** 'storage' ki khabar login ki hai? key na ho: sab kuch mita diya gaya. */
export const isLogin = (e: StorageEvent) => e.key === PLACE || e.key === null;
const entry = (): Entry | Session | null => { try { return JSON.parse(localStorage.getItem(PLACE) ?? 'null') as Entry | Session | null; } catch { return null; } };
const note = (e: Entry) => localStorage.setItem(PLACE, JSON.stringify(e));
/** 6.3 tak ka login: chabi khuli likhi hui. */
const isOld = (e: Entry | Session): e is Session => 'secretKey' in e;

// ---------- taala ----------
/** string: jahan browser ki apni encryption nahi (HTTPS ke baghair), wahan libsodium. */
type Lock = CryptoKey | string;
const STORE = 'lock';
let line: Promise<unknown> = Promise.resolve();
/** Aik waqt mein aik kaam: log out ka mitana baad wale login ke taale ko na lag jaye. */
const inLine = <T,>(job: () => Promise<T>): Promise<T> => { const mine = line.then(job); line = mine.catch(() => {}); return mine; };
/** make: taala na ho to yeh rakh do. Dekhna aur rakhna aik hi transaction mein, warna do tabs do taale bana lein. */
const withStore = (mode: IDBTransactionMode, work: (store: IDBObjectStore, say: (l: Lock | null) => void) => void) => new Promise<Lock | null>((done, fail) => {
  const late = setTimeout(() => fail(new Error('IndexedDB did not answer')), 5000); // Safari mein kabhi jawab hi nahi aata
  const opening = indexedDB.open('enclave-login', 1);
  opening.onupgradeneeded = () => { opening.result.createObjectStore(STORE); };
  opening.onerror = () => fail(opening.error);
  opening.onsuccess = () => {
    const db = opening.result;
    let found: Lock | null = null;
    const end = (go: () => void) => { clearTimeout(late); db.close(); go(); };
    try {
      const all = db.transaction(STORE, mode);
      all.oncomplete = () => end(() => done(found));
      all.onabort = () => end(() => fail(all.error));
      work(all.objectStore(STORE), (l) => { found = l; });
    } catch (e) { end(() => fail(e)); }
  };
});
const readLock = () => withStore('readonly', (store, say) => { const r = store.get(PLACE); r.onsuccess = () => say((r.result as Lock | undefined) ?? null); });
const dropLock = () => withStore('readwrite', (store) => { store.delete(PLACE); });
const keepLock = (made: Lock) => withStore('readwrite', (store, say) => {
  const r = store.get(PLACE);
  r.onsuccess = () => {
    if (r.result) return say(r.result as Lock);
    store.put(made, PLACE);
    say(made);
  };
});
async function theLock() {
  const web = globalThis.crypto.subtle as SubtleCrypto | undefined;
  if (web) try { return await keepLock(await web.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])); } catch { /* kuch browser private window mein aisi chabi nahi rakhte */ }
  return keepLock(crypt.randomSecret());
}

// Naam aur id bhi taale se jure hain: aik login ka dabba doosre ke naam par nahi khulta.
const bound = (e: Entry) => new TextEncoder().encode(`enclave-session-v1|${e.username}|${e.id}`);
async function encryptKey(secretKey: string, lock: Lock, e: Entry) {
  if (typeof lock === 'string') return crypt.lockOnDevice({ secretKey, id: e.id }, lock);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bound(e) }, lock, new TextEncoder().encode(secretKey));
  return btoa(String.fromCharCode(...iv, ...new Uint8Array(box)));
}
async function decryptKey(box: string, lock: Lock, e: Entry): Promise<string | null> {
  if (typeof lock === 'string') {
    await crypt.ready;
    const inside = crypt.openOnDevice(box, lock) as { secretKey?: unknown; id?: unknown } | null;
    return inside?.id === e.id && typeof inside.secretKey === 'string' ? inside.secretKey : null;
  }
  const raw = Uint8Array.from(atob(box), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: bound(e) }, lock, raw.subarray(12)));
}

let open: (Session & { id: string }) | null = null;
const flags = ({ guest, kept }: Session | Entry) => ({ ...(guest && { guest }), ...(kept && { kept }) });

async function save(who: Session, must: boolean) {
  await crypt.ready;
  const e: Entry = { id: crypt.publicKeyOf(who.secretKey), username: who.username, ...flags(who) };
  open = { ...who, id: e.id };
  try {
    const lock = await inLine(theLock);
    e.box = await encryptKey(who.secretKey, lock!, e);
  } catch (x) {
    console.warn('This browser cannot keep the login:', x);
    if (!must) return; // purana login jaisa tha waisa hi: agli dafa phir koshish
  }
  note(e);
}

export const session = {
  /** Is browser mein login likha hai? Kholne se pehle bhi pata chalta hai. */
  any: () => !!entry(),
  /** Maujooda login. Doosri tab mein log out ho chuka ho, ya wahan koi aur account ho, to null. */
  get(): Session | null {
    const e = entry();
    if (!e || !open || (isOld(e) ? e.secretKey !== open.secretKey : e.id !== open.id)) return null;
    return { username: open.username, secretKey: open.secretKey, ...flags(e) };
  },
  /** Is tab ka aakhri login, chahe doosri tab use mita chuki ho. */
  last: (): Session | null => open && { username: open.username, secretKey: open.secretKey, ...flags(open) },
  /** Safha khulne par aik dafa: band chabi ko memory mein kholo. null: login karna parega. */
  async load(): Promise<Session | null> {
    const e = entry();
    if (!e) return null;
    if (isOld(e)) { await save(e, false); return this.get(); }
    try {
      const lock = e.box ? await inLine(readLock) : null;
      const secretKey = lock && await decryptKey(e.box!, lock, e);
      if (secretKey) open = { username: e.username, secretKey, id: e.id, ...flags(e) };
    } catch (x) { console.warn('The saved login could not be opened:', x); }
    return this.get();
  },
  set: (who: Session) => save(who, true),
  /** "Mera device" ke liye chabi rakhi ja chuki. */
  markKept() {
    const e = entry();
    if (e && open && !isOld(e) && e.id === open.id) note({ ...e, kept: true });
  },
  /** Is browser mein ab kis ka login likha hai. */
  owner: () => entry()?.username ?? null,
  /** Sirf is tab se: likha hua login kisi aur tab ka hai. */
  leave() { open = null; },
  clear() {
    localStorage.removeItem(PLACE);
    open = null;
    inLine(dropLock).catch(() => {});
  },
};
