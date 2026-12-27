// Ginti, tareekh aur graph ke khane. Koi DOM nahi: test/admin.test.ts isay seedha jaanchta hai.
import type { Role } from '../types';
import { ipText, placeText } from '../lib/watch';
import type { Account, Alert, Day, LogLine } from './server';

export const DAY = 86_400_000;
const MB = 1_048_576;
export const GB = 1000 * MB; // MAX_STORAGE_MB=5000 yahan 5 GB
export const dateText = (ts: number) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const clockText = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const timeText = (ts: number) => `${dateText(ts)}, ${clockText(ts)}`;
export const number = (n: number) => n.toLocaleString('en');
export const count = (n: number, one: string) => `${number(n)} ${one}${n === 1 ? '' : 's'}`;
export function sizeText(n: number) {
  if (!n) return '0 MB';
  if (n < MB) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return n < GB ? `${(n / MB).toFixed(n < 10 * MB ? 1 : 0).replace('.0', '')} MB` : `${(n / GB).toFixed(1).replace('.0', '')} GB`;
}
export function agoText(ts: number, now = Date.now()) {
  const min = Math.floor((now - ts) / 60_000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${count(Math.floor(min / 60), 'hour')} ago`;
  return min < 7 * 24 * 60 ? `${count(Math.floor(min / 1440), 'day')} ago` : dateText(ts);
}

export const greeting = (hour: number) => (hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
/** Kitni der se: 3 days, 5 hours. */
export const spanText = (ms: number) => (ms < 3_600_000 ? count(Math.max(1, Math.floor(ms / 60_000)), 'minute') : ms < 2 * DAY ? count(Math.floor(ms / 3_600_000), 'hour') : count(Math.floor(ms / DAY), 'day'));
/** Excel ke liye. = + - @ se shuru hone wala naam wahan formula ban kar chal jata, is liye aage nishan lagta hai. */
export const csvOf = (rows: (string | number | null)[][]) => `\uFEFF${rows.map((r) => r.map((v) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}).join(',')).join('\r\n')}\r\n`;

// ---------- roles ----------
export const RANK: Record<Role, number> = { moderator: 1, admin: 2, owner: 3 };
export const ROLES: Record<Role, string> = { owner: 'Owner', admin: 'Admin', moderator: 'Moderator' };
export const rank = (role: Role | null) => (role ? RANK[role] : 0);
/** Kya main is account par kuch kar sakta hoon? Server bhi yehi jaanchta hai. */
export const canTouch = (mine: Role, me: string, a: Account) => a.username !== me && rank(a.role) < RANK[mine];

// ---------- accounts ----------
export const ACTIVE = { week: 'This week', month: 'This month', old: 'Over a month ago', hidden: 'Hidden by them' };
const ORDER = ['week', 'month', 'old', null, 'hidden'];
export type Sort = 'name' | 'role' | 'joined' | 'activity' | 'bytes' | 'status';
export const FILTERS = {
  all: ['All', () => true], staff: ['With a role', (a) => !!a.role], fresh: ['New', (a, now) => (a.joined ?? 0) > now - 30 * DAY],
  quiet: ['Not active', (a) => a.activity === 'old'], suspended: ['Suspended', (a) => a.suspended],
} satisfies Record<string, [string, (a: Account, now: number) => boolean]>;
export type Filter = keyof typeof FILTERS;
const KEY: Record<Sort, (a: Account) => string | number> = {
  name: (a) => a.name, role: (a) => -rank(a.role), joined: (a) => a.joined ?? 0, activity: (a) => ORDER.indexOf(a.activity), bytes: (a) => a.bytes, status: (a) => Number(!a.suspended),
};
export function pickAccounts(all: Account[], { word, show, sort, down }: { word: string; show: Filter; sort: Sort; down: boolean }, now = Date.now()) {
  const w = word.trim().toLowerCase().replace(/^@/, '');
  const key = KEY[sort];
  return all.filter((a) => (!w || a.username.includes(w) || a.name.toLowerCase().includes(w)) && FILTERS[show][1](a, now)).sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * (down ? -1 : 1) || (a.username < b.username ? -1 : 1);
  });
}

// ---------- graphs ----------
export const RANGES = { week: '7 days', month: '30 days', quarter: '3 months', year: '12 months' };
export type Range = keyof typeof RANGES;
export interface Slot { from: string; to: string; label: string; short: string }
// Din likhai ki shakal mein (2026-12-27), aur hisaab UTC mein: ghari aage peeche hone se koi din na chhoote na dohraye.
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const dayAt = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const say = (day: string, how: Intl.DateTimeFormatOptions) => new Date(at(day)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...how });
const dm = (day: string) => say(day, { day: 'numeric', month: 'short' });
export function slotsFor(range: Range, today: string): Slot[] {
  if (range === 'year') {
    const [y, m] = today.split('-').map(Number) as [number, number];
    return Array.from({ length: 12 }, (_, i) => {
      const from = dayAt(Date.UTC(y, m - 12 + i, 1));
      return { from, to: dayAt(Date.UTC(y, m - 11 + i, 0)), label: say(from, { month: 'long', year: 'numeric' }), short: say(from, { month: 'short' }) };
    });
  }
  const [slots, days] = range === 'week' ? [7, 1] : range === 'month' ? [30, 1] : [13, 7];
  return Array.from({ length: slots }, (_, i) => {
    const to = dayAt(at(today) - (slots - 1 - i) * days * DAY);
    const from = dayAt(at(to) - (days - 1) * DAY);
    return { from, to, label: days === 1 ? (to === today ? 'Today so far' : say(to, { weekday: 'short', day: 'numeric', month: 'short' })) : `${dm(from)} to ${dm(to)}`, short: dm(from) };
  });
}
export type How = 'sum' | 'average' | 'last';
/** Har khane ka number. null: tab ginti hoti hi nahi thi. Beech ke jin dinon ka kuch nahi likha, server band tha: sifar. */
export function valuesFor(slots: Slot[], days: Day[], key: 'active' | 'messages' | 'space', how: How, today: string): (number | null)[] {
  const first = days[0]?.day;
  return slots.map(({ from, to }) => {
    if (!first || to < first) return null;
    if (how === 'last') return days.findLast((d) => d.day <= to)?.[key] ?? null;
    const sum = days.reduce((n, d) => (d.day >= from && d.day <= to ? n + d[key] : n), 0);
    if (how === 'sum') return sum;
    const [a, z] = [from < first ? first : from, to > today ? today : to];
    return Math.round((sum / ((at(z) - at(a)) / DAY + 1)) * 10) / 10;
  });
}
const localDay = (ts: number) => { const d = new Date(ts); return dayAt(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };
/** Aakhri n poore din un se pehle ke n dinon ke muqable mein, feesad. Aaj adhoora hai, is liye ginti mein nahi. null: muqable ka data nahi. */
export function changeOf(days: Day[], key: 'active' | 'messages', range: Range, today: string): number | null {
  const n = { week: 7, month: 30, quarter: 91, year: 365 }[range];
  const from = (back: number) => dayAt(at(today) - back * DAY);
  if (!days[0] || days[0].day > from(2 * n)) return null;
  const sum = (a: string, z: string) => days.reduce((t, d) => (d.day >= a && d.day < z ? t + d[key] : t), 0);
  const before = sum(from(2 * n), from(n));
  return before ? Math.round((sum(from(n), today) / before - 1) * 100) : null;
}
/** Naye accounts: yeh pehle se maloom hai (joined), is liye purane dinon ka bhi dikhta hai. */
export function joinedIn(slots: Slot[], accounts: Account[], today: string): number[] {
  const out = slots.map(() => 0);
  for (const { joined } of accounts) {
    if (!joined) continue;
    const day = localDay(joined) > today ? today : localDay(joined); // is browser ki ghari server se aage ho sakti hai
    const i = slots.findIndex((s) => day >= s.from && day <= s.to);
    if (i >= 0) out[i]!++;
  }
  return out;
}
/** Graph ke kinare par saaf number: 0, 5, 10. Jagah ho to poore MB ya GB. */
export function ticksFor(most: number, whole: boolean): number[] {
  if (!whole && most >= 1024) { const unit = most >= GB ? GB : most >= MB ? MB : 1024; return ticksFor(most / unit, false).map((t) => t * unit); }
  if (most <= 0) return whole ? [0, 1] : [0];
  const rough = most / 4;
  const ten = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 2.5, 5, 10].map((n) => n * ten).find((n) => n >= rough)!;
  if (whole) step = Math.max(1, Math.ceil(step));
  const ticks = [0];
  while (ticks.at(-1)! < most) ticks.push(ticks.length * step);
  return ticks;
}

// ---------- kis ne kya kiya ----------
/** Rokne ke sath likha hua: kitne din, aur kyun. */
export function termsOf(l: LogLine): string | null {
  if (!l.more || !['suspend', 'block-ip', 'unblock-ip', 'seen'].includes(l.what)) return null;
  try {
    if (l.what !== 'suspend') {
      const { ip, hours, why } = JSON.parse(l.more) as { ip?: string | null; hours?: number; why?: string | null };
      return [ip && ipText(ip), hours && `For ${hoursText(hours)}`, why].filter(Boolean).join('. ') || null;
    }
    const { days, why } = JSON.parse(l.more) as { days: number | null; why: string | null };
    return [days && `For ${count(days, 'day')}`, why].filter(Boolean).join('. ') || null;
  } catch { return null; }
}
/** 1 hour, 7 days. */
export const hoursText = (h: number) => (h < 24 ? count(h, 'hour') : count(Math.round(h / 24), 'day'));
const DID: Record<string, (l: LogLine) => string> = {
  note: () => 'wrote a note about', 'note-gone': () => 'deleted a note about', 'cancel-invite': () => 'cancelled an invite link',
  suspend: () => 'suspended', allow: () => 'allowed again', 'log-out': () => 'logged out', dismiss: () => 'dismissed a report about', remove: () => 'deleted the account',
  'cancel-invites': () => 'cancelled the unused invite links', 'join-mode': (l) => (l.more === 'open' ? 'let anyone create an account' : 'limited new accounts to invite links'),
  announce: () => 'published an announcement', 'announce-end': () => 'removed the announcement', backup: () => 'started a backup',
  'block-ip': () => 'blocked an internet address', 'unblock-ip': () => 'unblocked an internet address', seen: (l) => (l.target ? 'marked an alert as seen, about' : 'marked an alert as seen'), 'show-email': () => 'opened the email address of',
  role: (l) => (l.more === 'admin' || l.more === 'moderator' ? `gave the ${ROLES[l.more]} role to` : 'took away the role of'), 'hand-over': () => 'handed the server over to',
};
export const didText = (l: LogLine) => (Object.hasOwn(DID, l.what) ? DID[l.what]!(l) : l.what);
export const KINDS: Record<string, [string, string[]]> = {
  all: ['Everything', []], accounts: ['Accounts', ['suspend', 'allow', 'log-out', 'remove', 'note', 'note-gone', 'show-email']], reports: ['Reports', ['dismiss']],
  roles: ['Roles', ['role', 'hand-over']], security: ['Security', ['block-ip', 'unblock-ip', 'seen']], server: ['Server', ['cancel-invite', 'cancel-invites', 'join-mode', 'announce', 'announce-end', 'backup']],
};
export const initials = (name: string, username: string) => {
  const words = name.split(/\s+/).map((w) => /[\p{L}\p{N}]/u.exec(w)?.[0]).filter((c): c is string => !!c);
  const [a = username[0]!, z] = [words[0], words.length > 1 ? words.at(-1) : undefined];
  return `${a}${z ?? ''}`.toUpperCase();
};

// ---------- khatre ki ghanti, emails ----------
/** 12 minutes, 3 hours: pehle se aakhri tak. */
export function alertText(a: Alert, me: string, nameOf: (u: string) => string, device: string, now = Date.now()): [title: string, more: string] {
  const span = (first: number) => (a.last - first < 60_000 ? 'within a minute' : `in ${spanText(a.last - first)}`);
  const last = `Last one: ${agoText(a.last, now).replace('Just', 'just')}.`;
  if (a.kind === 'ip') return [`${number(a.n)} wrong passwords from ${ipText(a.ip)}`, `${[placeText(a.place), a.accounts ? `on ${count(a.accounts, 'account')}` : 'for usernames that do not exist', span(a.first)].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())}. ${last}`];
  if (a.kind === 'account') return [`${number(a.n)} wrong passwords for ${nameOf(a.username)}`, `From ${number(a.places)} addresses, ${span(a.first)}. ${last} None of them opened the account.`];
  const you = a.username === me;
  const did = a.what === 'reset' ? 'set a new password with a code by email' : 'logged in on a new device';
  return [`${you ? 'You' : nameOf(a.username)} ${did}`, `${[device, placeText(a.place), ipText(a.ip), agoText(a.last, now).replace('Just', 'just')].filter(Boolean).join(', ')}. ${you ? 'If this was not you, change your password now.' : 'If it was not them, log the account out and call them.'}`];
}
const LETTERS: Record<string, string> = {
  signup: 'Code for a new account', reset: 'Code for a new password', email: 'Code to confirm an address',
  password: 'Password was changed', moved: 'Address was changed', have: 'Already has an account',
};
export const letterText = (kind: string) => (Object.hasOwn(LETTERS, kind) ? LETTERS[kind]! : kind);
/** Resend ka jawab saaf lafzon mein. */
export function whyText(why: string) {
  if (why === 'no answer') return 'Resend did not answer.';
  const code = Number(why.slice(0, 3));
  return code === 422 ? 'Resend did not accept this address.' : code === 401 || code === 403 ? 'Resend refused the key or the domain.' : code === 429 ? 'The limit at Resend was reached.' : code >= 500 ? 'Resend had a problem of its own.' : 'Resend refused the email.';
}
