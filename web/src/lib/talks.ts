// Calls ka hisaab, chat mein pare hue call ke nishanon se. Server ko calls ki koi fehrist nahi deni parti: yeh sab isi device par banta hai.
import type { CallHow, Chat, Item } from '../types';
import { midnight } from './format';

const DAY = 86_400_000;
export const DAYS = 7;
const KNOCK = 2 * DAY; // is se purani missed call par "darwaza khatkhatana" be-maani hai

export interface Talk {
  chat: string; who: string;
  count: number; seconds: number;   // jin mein baat hui
  days: readonly number[];          // aakhri saat din, aaj sab se aakhir mein: har din kitni calls
  last: { ts: number; mine: boolean; how: CallHow };
  missed: number;                   // us ki aakhri call jis ka maine jawab nahi diya, kab ki. 0: koi nahi
}
/** Hafte ka pehla lamha: is se purani calls nahi ginte. */
export const weekFrom = (now: number) => midnight(midnight(now) - (DAYS - 1) * DAY + DAY / 2); // +12 ghante: ghari aage peeche ho to bhi wohi din

const known = new WeakMap<Chat, { day: number; talk: Talk | null }>();
/** Aik dost ke sath calls. null: is hafte koi call nahi. Chat badle to hi dobara ginte hain. */
export function talkOf(chat: Chat, me: string, now = Date.now()): Talk | null {
  if (chat.kind !== 'direct') return null;
  const day = midnight(now);
  const had = known.get(chat);
  if (had?.day === day) return had.talk;
  const talk = count(chat, me, now);
  known.set(chat, { day, talk });
  return talk;
}
function count(chat: Chat, me: string, now: number): Talk | null {
  const from = weekFrom(now);
  const items: Pick<Item, 'from' | 'ts' | 'content'>[] = [...chat.items.values()];
  if (chat.last && !chat.items.has(chat.last.cid)) items.push(chat.last);
  const who = chat.id.split(':').find((u) => u !== me);
  if (!who) return null;
  const days = Array.from({ length: DAYS }, () => 0);
  let [n, seconds, missed, settled] = [0, 0, 0, 0];
  let last: Talk['last'] | null = null;
  for (const { from: by, ts, content } of items) {
    const call = content?.kind === 'call' && !content.deleted ? content.call : undefined;
    const mine = by === me;
    if (mine || call?.how === 'ended') settled = Math.max(settled, ts); // maine kuch likha ya baat ho gayi: jawab diya ja chuka
    if (!call || ts < from) continue;
    if (!last || ts > last.ts) last = { ts, mine, how: call.how };
    if (call.how === 'missed' && !mine) missed = Math.max(missed, ts);
    if (call.how !== 'ended') continue;
    n++;
    seconds += call.seconds;
    const at = DAYS - 1 - Math.round((midnight(now) - midnight(ts)) / DAY);
    if (at >= 0 && at < DAYS) days[at]!++;
  }
  return last && { chat: chat.id, who, count: n, seconds, days, last, missed: missed > settled && missed > now - KNOCK ? missed : 0 };
}
/** Is hafte jin se call hui ya hote hote reh gayi, taaza sab se upar. */
export const talksOf = (chats: ReadonlyMap<string, Chat>, me: string, now = Date.now()) =>
  [...chats.values()].flatMap((c) => talkOf(c, me, now) ?? []).sort((a, b) => b.last.ts - a.last.ts);

export interface Past { cid: string; ts: number; mine: boolean; how: CallHow; seconds: number }
/** Aik dost ke sath sab calls jo is device par aa chuki hain, taaza pehle. */
export const callsOf = (chat: Chat, me: string): Past[] => [...chat.items.values()]
  .flatMap(({ cid, ts, from, content }) => (content?.kind === 'call' && !content.deleted && content.call ? [{ cid, ts, mine: from === me, ...content.call }] : []))
  .sort((a, b) => b.ts - a.ts);

/** Kitni der baat hui: "45 s", "12 min", "1 h 5 min". */
export function spanText(seconds: number) {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const min = Math.round(seconds / 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
}
/** Naam jo jaag rahe hain: "Hina, Omar and 3 more". */
export const someNames = (names: readonly string[]) => (names.length < 3 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);
