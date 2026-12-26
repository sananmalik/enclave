// Rakhe hue naam, khane aur parday: yahan badlein to baqi devices par bhi. Dabba meri apni key se lock ho kar jata hai, server nahi khol sakta.
import * as crypt from '../lib/crypto';
import { folders, nicknames, synced, touched, wallpapers } from '../lib/local';
import { api, codeOf } from '../lib/net';
import { mergeThings, placeOf, readThings, sameThings, SHARED, splitPlace, writeThings, type Shared, type Things } from '../lib/things';
import type { Person, Sealed } from '../types';
import { get, set } from './store';

const STORES = { nicknames, folders, wallpapers };
type Value = string | { name: string; at: number; chats: string[] };
const ME = { chat: 'things' };

/** Yahan jo abhi hai. Is version se pehle ki cheezon ka waqt nahi likha: sab se purani maani jati hain. */
function here(user: string): Things {
  const out: Things = new Map();
  const when = touched.all(user);
  for (const [place, at] of Object.entries(when)) if (splitPlace(place)) out.set(place, [at, null]);
  for (const kind of SHARED) for (const [id, value] of Object.entries(STORES[kind].all(user))) out.set(placeOf(kind, id), [when[placeOf(kind, id)] ?? 1, value]);
  return out;
}
const named = (p: Person, own: string | undefined): Person => {
  const real = p.realName ?? p.name;
  return { ...p, name: own || real, realName: own ? real : undefined };
};
/** Screen ko wohi dikhao jo device par likha hai. */
function show(user: string) {
  const nick = nicknames.all(user);
  set((s) => {
    const change = [...s.people.values()].filter((p) => (p.realName ? p.name : undefined) !== nick[p.username]);
    const people = change.length ? new Map(s.people) : s.people;
    for (const p of change) (people as Map<string, Person>).set(p.username, named(p, nick[p.username]));
    return { people, folders: folders.all(user), walls: wallpapers.all(user) };
  });
}
function put(user: string, next: Things) {
  const was = here(user);
  for (const [place, [at, value]] of next) {
    const old = was.get(place);
    const [kind, id] = splitPlace(place)!;
    if (JSON.stringify(old?.[1] ?? null) !== JSON.stringify(value)) STORES[kind].set(user, id, (value ?? undefined) as never);
    if (old?.[0] !== at) touched.set(user, place, at);
  }
  for (const place of was.keys()) if (!next.has(place)) touched.set(user, place, undefined); // bohat purana mitane ka nishan
}

let timer = 0;
/** User ne yahan kuch badla (undefined: mitaya). Foran yahan, thori der mein sab jagah. */
export function change(kind: Shared, id: string, value: Value | undefined) {
  const { username } = get().me!;
  const place = placeOf(kind, id);
  STORES[kind].set(username, id, value as never);
  touched.set(username, place, Math.max(Date.now(), (touched.all(username)[place] ?? 0) + 1)); // ghari peeche ho tab bhi naya hi naya hai
  synced.set(username, 'due', 1);
  show(username);
  later(1200);
}
function later(ms: number) { clearTimeout(timer); timer = window.setTimeout(() => void sync(), ms); }

let latest = -1; // server ka aakhri suna hua number. -1: purana server, wahan yeh hai hi nahi
let busy = false;
let heard: number | null = null; // kaam ke dauran aayi khabar
/** List ya live khabar se: server par yeh number hai. */
export function thingsAt(n: number | undefined) {
  const { me } = get();
  if (n === undefined || !me) return;
  if (busy) heard = n; else latest = n;
  show(me.username); // doosri tab ne badla ho to number to wohi hoga, screen purani
  void sync();
}
export const forgetThings = () => { clearTimeout(timer); latest = -1; heard = null; };

async function sync() {
  const { me } = get();
  if (busy || !me || latest < 0) return;
  const { username, self } = me;
  const mine = () => get().me?.username === username;
  const done = (n: number) => { latest = n; synced.set(username, 'n', n); synced.set(username, 'due', undefined); };
  const state = synced.all(username);
  if (state.n === latest && !state.due) return;
  busy = true;
  try {
    for (let tries = 0; tries < 5; tries++) {
      const got = await api<{ n: number } & Partial<Sealed>>('things');
      if (!mine()) return;
      const inside = got.box ? crypt.unseal(got as Sealed, { from: username, ...ME }, self) : null;
      const theirs = readThings(inside?.kind === 'things' ? inside.list : null);
      const all = mergeThings(theirs, here(username));
      put(username, all);
      show(username);
      if (sameThings(all, theirs)) return done(got.n);
      try {
        const { n } = await api<{ n: number }>('things', { base: got.n, ...crypt.seal({ kind: 'things', list: writeThings(all) }, { from: username, ...ME, cid: crypt.randomId() }, [{ username, shared: self }]) });
        if (!mine()) return;
        if (sameThings(here(username), all)) return done(n); // warna bhejte bhejte yahan kuch aur badla: dobara
      } catch (e) {
        if (codeOf(e) !== 'changed') throw e; // doosre device ne abhi likha: pehle woh dekho
      }
    }
  } catch (e) {
    // Net aate hi list khud yeh dobara chalati hai.
    if (mine() && ['offline', 'too_many'].includes(codeOf(e) ?? '')) later(60_000);
  } finally {
    busy = false;
    if (heard !== null) { latest = heard; heard = null; void sync(); }
  }
}
