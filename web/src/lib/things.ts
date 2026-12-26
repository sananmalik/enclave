// Rakhe hue naam, khane aur parday sab devices par aik jaise. Yahan sirf milane ka hisaab; bhejna mangwana state/things.ts mein.
// Har cheez ke sath likha hota hai kab badli: do devices ne alag alag badla ho to dono rehte hain, aur aik hi cheez par baad wala jeetta hai.
// Mitayi hui cheez ka nishan (null) bhi jata hai, warna doosra device use wapas le aata.
import type { Folder } from './local';

export const SHARED = ['nicknames', 'folders', 'wallpapers'] as const;
export type Shared = (typeof SHARED)[number];
/** Pata "nicknames/sara", aur [kab, kya]. */
export type Things = Map<string, [at: number, value: unknown]>;

const isText = (v: unknown, most: number) => typeof v === 'string' && !!v && v.length <= most;
function folderOf(v: unknown): Folder | null {
  const f = v as Folder | null;
  return f && typeof f === 'object' && isText(f.name, 40) && Number.isFinite(f.at) && Array.isArray(f.chats) && f.chats.every((c) => isText(c, 100)) ? { name: f.name, at: f.at, chats: f.chats } : null;
}
export const placeOf = (kind: Shared, id: string) => `${kind}/${id}`;
export function splitPlace(place: string): [Shared, string] | null {
  const cut = place.indexOf('/');
  const kind = SHARED.find((k) => k === place.slice(0, cut));
  return kind && cut + 1 < place.length ? [kind, place.slice(cut + 1)] : null;
}
/** Server se aaya (khola hua) dabba. Purane ya naye version ki anjaan cheez chhor dete hain. */
export function readThings(v: unknown): Things {
  const out: Things = new Map();
  for (const row of Array.isArray(v) ? v as unknown[] : []) {
    if (!Array.isArray(row)) continue;
    const [place, at, value] = row as unknown[];
    const where = typeof place === 'string' && splitPlace(place);
    if (!where || typeof at !== 'number' || !Number.isFinite(at)) continue;
    const good = value === null ? null : where[0] === 'folders' ? folderOf(value) : isText(value, 40) ? value : undefined;
    if (good !== undefined && !(good === null && value !== null)) out.set(place as string, [at, good]);
  }
  return out;
}
export const writeThings = (t: Things) => [...t].sort(([a], [b]) => (a < b ? -1 : 1)).map(([place, [at, value]]) => [place, at, value]);
export const sameThings = (a: Things, b: Things) => JSON.stringify(writeThings(a)) === JSON.stringify(writeThings(b));

const KEEP_GONE = 365 * 86_400_000;
/** Dono taraf se dekho jawab aik hi hai, chahe koi pehle milaye. */
export function mergeThings(a: Things, b: Things, now = Date.now()): Things {
  const out: Things = new Map(a);
  for (const [place, mine] of b) {
    const other = out.get(place);
    if (!other || mine[0] > other[0] || (mine[0] === other[0] && JSON.stringify(mine[1]) > JSON.stringify(other[1]))) out.set(place, mine);
  }
  // Do devices ne apna apna "Family" bana rakha tha: aik khana, dono ki chats.
  const byName = new Map<string, [string, number, Folder]>();
  const folders = [...out].flatMap(([place, [at, v]]) => (v && place.startsWith('folders/') ? [[place, at, v as Folder] as [string, number, Folder]] : []))
    .sort((x, y) => x[2].at - y[2].at || (x[0] < y[0] ? -1 : 1));
  for (const [place, at, f] of folders) {
    const name = f.name.toLowerCase();
    const first = byName.get(name);
    if (!first) { byName.set(name, [place, at, f]); continue; }
    const then = Math.max(first[1], at) + 1;
    const both = { ...first[2], chats: [...new Set([...first[2].chats, ...f.chats])] };
    byName.set(name, [first[0], then, both]);
    out.set(first[0], [then, both]);
    out.set(place, [then, null]);
  }
  for (const [place, [at, v]] of out) if (v === null && at < now - KEEP_GONE) out.delete(place);
  return out;
}
