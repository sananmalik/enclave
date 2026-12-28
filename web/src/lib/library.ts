// Aik chat ki saari cheezein: kaun si kis khane mein jati hai, link kahan se nikalte hain, aur unwan. DOM ke baghair, taake test ho sake.
import type { Item } from '../types';
import { midnight, readMessageLink, splitLinks } from './format';

export type Shelf = 'media' | 'files' | 'voice' | 'links';
export const SHELVES: readonly Shelf[] = ['media', 'files', 'voice', 'links'];
export type Order = 'new' | 'size';
/** size: server par asli jagah. */
export interface Filed { item: Item; size: number }

/** Photo, aur woh video jis ki tasveer hai, khano mein; baghair tasveer wali video files mein. null: yahan nahi dikhti. */
export function shelfOf({ id, content: c }: Item): Exclude<Shelf, 'links'> | null {
  if (!id || !c?.file?.id || c.once || c.deleted) return null;
  if (c.kind === 'image' || (c.kind === 'video' && c.file.thumb)) return 'media';
  return c.kind === 'voice' ? 'voice' : 'files';
}
export const putInOrder = (list: readonly Filed[], order: Order) => [...list].sort((a, b) => (order === 'size' ? b.size - a.size : 0) || b.item.id! - a.item.id!);

/** Message ke links, har aik aik dafa. ||Chhupi baat|| ka link yahan khul kar nahi aata, aur apne hi server ke message ka link bhi nahi. */
export function linksOf({ content: c }: Item, origin: string): string[] {
  if (!c?.text || c.deleted || c.kind === 'poll' || c.kind === 'game' || c.kind === 'call' || !/https?:/.test(c.text)) return [];
  const found = splitLinks(c.text.replace(/\|\|[\s\S]*?\|\|/g, ' ')).filter((_, i) => i % 2);
  return [...new Set(found)].filter((l) => !readMessageLink(l, origin));
}

const month = new Intl.DateTimeFormat('en-GB', { month: 'long' });
const monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
/** Kis waqt ki hai: aaj, kal, yeh hafta, phir mahine ka naam. */
export function spanOf(ts: number, now = Date.now()) {
  const days = Math.round((midnight(now) - midnight(ts)) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'Last 7 days';
  return (new Date(ts).getFullYear() === new Date(now).getFullYear() ? month : monthYear).format(ts);
}
/** Lagataar aik hi waqt wali cheezein aik unwan ke neeche. */
export function inSpans<T>(list: readonly T[], at: (x: T) => number, now = Date.now()) {
  const out: { name: string; list: T[] }[] = [];
  for (const x of list) {
    const name = spanOf(at(x), now);
    if (out.at(-1)?.name === name) out.at(-1)!.list.push(x); else out.push({ name, list: [x] });
  }
  return out;
}
