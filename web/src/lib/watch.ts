// Security log ki likhai: portal mein sab ki, aur Settings mein har shakhs ki apni.
import type { Device } from '../types';

export interface Watched { id: number; ts: number; what: string; username?: string | null; ip: string | null; place: string | null; device: string | null; known: number | null }

/** good: theek. note: dekhne layak. bad: ghalat koshish ya inkaar. */
export type Tone = 'good' | 'note' | 'bad';
const WHAT: Record<string, [string, Tone]> = {
  login: ['Logged in', 'good'], signup: ['Created the account', 'good'], portal: ['Opened the admin portal', 'good'],
  password: ['Changed the password', 'note'], reset: ['Set a new password with a code by email', 'note'], email: ['Changed the email address', 'note'],
  wrong: ['Wrong password', 'bad'], 'wrong-code': ['Wrong code from an email', 'bad'], 'wrong-again': ['Wrong password while logged in', 'bad'],
  held: ['Stopped for 15 minutes after too many tries', 'bad'], suspended: ['Tried to log in while suspended', 'bad'], refused: ['Refused, the address is blocked', 'bad'],
};
export function whatOf({ what, known }: { what: string; known: number | null }): [string, Tone] {
  if (what === 'login' && known === 0) return ['Logged in on a new device', 'note'];
  return Object.hasOwn(WHAT, what) ? WHAT[what]! : [what, 'note'];
}
/** IPv6 mein ghar ka hissa hi rakha jata hai (/64), poora pata nahi. */
export const ipText = (ip: string) => (ip.includes(':') ? `${ip}::/64` : ip || 'Not known');
const names = new Intl.DisplayNames(['en'], { type: 'region' });
export function placeText(place: string | null) {
  if (!place) return null;
  if (place === 'T1') return 'Tor network';
  try { return names.of(place) ?? place; } catch { return place; }
}

/** Jis ko maine abhi tak "mera" nahi kaha. Yeh device khud hamesha mera hai. */
export const strangers = (list: readonly Device[] | null, mine: Readonly<Record<string, true>>) => (list ?? []).filter((d) => !d.current && !mine[d.id]);
