// Tayyar waqt: message baad mein bhejne aur poll band karne ke liye. Aksar log inhi mein se aik chahte hain.
const HOUR = 3_600_000;
const SOON = 60_000;
export const MONTH = 30 * 24 * HOUR;
const time = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = (now: number, add: number, hour: number) => { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add, hour).getTime(); }; // ghari aage peeche ho to bhi wohi ghanta

export interface Quick { name: string; note: string; at: number; words: string }
/** Teen waqt, abhi ke hisaab se: guzra hua waqt kabhi nahi, aur do aik jaise bhi nahi. */
export function quickTimes(now = Date.now()): Quick[] {
  const h = new Date(now).getHours() + new Date(now).getMinutes() / 60;
  const make = (name: string, at: number, words = `${name.toLowerCase()} at ${time(at)}`): Quick => ({ name, note: time(at), at, words });
  const tomorrow = make('Tomorrow', day(now, 1, 9));
  if (h < 8) return [make('This morning', day(now, 0, 9)), make('Tonight', day(now, 0, 21)), tomorrow];
  const first = h < 20.5 ? make('Tonight', day(now, 0, 21)) : make('In an hour', Math.ceil((now + HOUR) / 300_000) * 300_000, 'in an hour');
  const today = new Date(now).getDay();
  const last = today === 0 ? make('Tomorrow night', day(now, 1, 21)) : make(today === 1 ? 'Next Monday' : 'Monday', day(now, 8 - today, 9));
  return [first, tomorrow, today === 0 ? last : { ...last, words: `${today === 1 ? 'next Monday' : 'Monday'} at ${last.note}` }];
}
/** Khud chuna hua waqt, button par: "on 30 Dec at 9:00 AM". */
export const whenWords = (at: number) => `on ${new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${time(at)}`;

export type Ends = 'never' | 'day' | 'three' | 'pick';
export const ENDS: readonly (readonly [Ends, string])[] = [['never', 'Never'], ['day', '1 day'], ['three', '3 days'], ['pick', 'Pick']];
/** Poll kab band hoga. null: chuna hua waqt theek nahi. undefined: kabhi nahi. */
export function endOf(ends: Ends, picked = '', now = Date.now()): number | null | undefined {
  if (ends === 'never') return undefined;
  if (ends !== 'pick') return now + (ends === 'day' ? 1 : 3) * 24 * HOUR;
  const at = new Date(picked).getTime();
  return at >= now + SOON && at <= now + MONTH ? at : null;
}
