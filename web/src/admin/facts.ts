// Ginti, tareekh aur graph ke khane. Koi DOM nahi: test/admin.test.ts isay seedha jaanchta hai.
import type { Role } from '../types';
import { ipText, placeText } from '../lib/watch';
import type { Account, Alert, Insights, LogLine, DoneReport } from './server';

export const DAY = 86_400_000;
const MB = 1_048_576;
export const GB = 1000 * MB; // MAX_STORAGE_MB=5000 yahan 5 GB
export const dateText = (ts: number) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const clockText = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const timeText = (ts: number) => `${dateText(ts)}, ${clockText(ts)}`;
export const number = (n: number) => n.toLocaleString('en');
export const count = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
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
/** Tang jagah ke liye: now, 5 min, 3 h, 2 d, phir tareekh. */
export function shortAgo(ts: number, now = Date.now()) {
  const min = Math.floor((now - ts) / 60_000);
  return min < 1 ? 'now' : min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h` : min < 7 * 1440 ? `${Math.floor(min / 1440)} d` : dateText(ts);
}

export { greeting } from '../lib/format';
/** Kitni der se: 3 days, 5 hours. */
export const spanText = (ms: number) => (ms < 3_600_000 ? count(Math.max(1, Math.floor(ms / 60_000)), 'minute') : ms < 2 * DAY ? count(Math.floor(ms / 3_600_000), 'hour') : count(Math.floor(ms / DAY), 'day'));
/** Excel ke liye. = + - @ se shuru hone wala naam wahan formula ban kar chal jata, is liye aage nishan lagta hai. */
export const csvOf = (rows: (string | number | null)[][]) => `\uFEFF${rows.map((r) => r.map((v) => {
  const s = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}).join(',')).join('\r\n')}\r\n`;

/** Baat kitni lambi: 45 s, 4 min 20 s, 12 min, 1 h 5 min. */
export function lengthText(seconds: number) {
  const s = Math.round(seconds), m = Math.round(s / 60);
  if (s < 60) return `${s} s`;
  if (s < 600) return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`;
  return m < 60 ? `${m} min` : m === 60 ? '1 h' : m % 60 && m < 6000 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${number(Math.round(m / 60))} h`;
}

// ---------- roles ----------
export const RANK: Record<Role, number> = { moderator: 1, admin: 2, owner: 3 };
export const ROLES: Record<Role, string> = { owner: 'Owner', admin: 'Admin', moderator: 'Moderator' };
export const rank = (role: Role | null) => (role ? RANK[role] : 0);
/** Kya main is account par kuch kar sakta hoon? Server bhi yehi jaanchta hai. */
export const canTouch = (mine: Role, me: string, a: Pick<Account, 'username' | 'role'>) => a.username !== me && rank(a.role) < RANK[mine];

// ---------- accounts ----------
export const ACTIVE = { week: 'This week', month: 'This month', old: 'Over a month ago', hidden: 'Hidden by them' };
export type Sort = 'name' | 'role' | 'joined' | 'activity' | 'bytes' | 'status';
export const FILTERS = { all: 'All', staff: 'With a role', fresh: 'New', quiet: 'Not active', suspended: 'Suspended' };
export type Filter = keyof typeof FILTERS;

// ---------- graphs ----------
export const RANGES = { day: '24 hours', week: '7 days', month: '30 days', quarter: '3 months', year: '12 months' };
export type Range = keyof typeof RANGES;
/** Kisi din ki koi ginti. */
type Counted<K extends string> = { day: string } & Record<K, number>;
export interface Slot { from: string; to: string; label: string; short: string }
// Din likhai ki shakal mein (2026-12-27), aur hisaab UTC mein: ghari aage peeche hone se koi din na chhoote na dohraye.
// Ghanta bhi isi tarah: 2026-12-27T21.
const HOUR = 3_600_000;
const at = (day: string) => Date.parse(day.length > 10 ? `${day}:00:00Z` : `${day}T00:00:00Z`);
const dayAt = (ts: number) => new Date(ts).toISOString().slice(0, 10);
const hourAt = (ts: number) => new Date(ts).toISOString().slice(0, 13);
const say = (day: string, how: Intl.DateTimeFormatOptions) => new Date(at(day)).toLocaleDateString('en-GB', { timeZone: 'UTC', ...how });
const dm = (day: string) => say(day, { day: 'numeric', month: 'short' });
/** today: aaj ka din. "day" ke liye abhi ka ghanta. */
export function slotsFor(range: Range, today: string): Slot[] {
  if (range === 'day') return Array.from({ length: 24 }, (_, i) => {
    const from = hourAt(at(today) - (23 - i) * HOUR);
    const short = hourText(Number(from.slice(11)));
    return { from, to: from, label: from === today ? 'This hour so far' : `${from.slice(0, 10) === today.slice(0, 10) ? 'Today' : say(from.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })}, ${short}`, short };
  });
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
export function valuesFor<K extends string>(slots: Slot[], days: Counted<K>[], key: K, how: How, today: string): (number | null)[] {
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
/** Aakhri n poore din un se pehle ke n dinon ke muqable mein, feesad. Aaj adhoora hai, is liye ginti mein nahi. null: muqable ka data nahi. */
export function changeOf<K extends string>(days: Counted<K>[], key: K, range: Range, today: string): number | null {
  const n = { day: 24, week: 7, month: 30, quarter: 91, year: 365 }[range];
  const from = (back: number) => (range === 'day' ? hourAt(at(today) - back * HOUR) : dayAt(at(today) - back * DAY));
  if (!days[0] || days[0].day > from(2 * n)) return null;
  const sum = (a: string, z: string) => days.reduce((t, d) => (d.day >= a && d.day < z ? t + d[key] : t), 0);
  const before = sum(from(2 * n), from(n));
  return before ? Math.round((sum(from(n), today) / before - 1) * 100) : null;
}
/** Rozana ki ginti (naye accounts, logins) khanon mein. since: is din se pehle ki ginti rakhi hi nahi jati. */
export const sumIn = (slots: Slot[], list: { day: string; n: number }[], since = ''): (number | null)[] =>
  slots.map(({ from, to }) => (to < since ? null : list.reduce((t, d) => (d.day >= from && d.day <= to ? t + d.n : t), 0)));
/** Theek itne hi khane, un se pehle ke: "pehle ke muqable mein" wali lakeer. */
export function slotsBefore(range: Range, today: string): Slot[] {
  if (range === 'day') return slotsFor('day', hourAt(at(today) - DAY));
  if (range === 'year') return slotsFor('year', dayAt(Date.UTC(Number(today.slice(0, 4)) - 1, Number(today.slice(5, 7)) - 1, 1)));
  return slotsFor(range, dayAt(at(today) - { week: 7, month: 30, quarter: 91 }[range] * DAY)).map((s) => (s.label === 'Today so far' ? { ...s, label: say(s.to, { weekday: 'short', day: 'numeric', month: 'short' }) } : s));
}

// ---------- kab zyada log likhte hain ----------
export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** 0 to 23 ko 9 pm jaisa. */
export const hourText = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`;
/** Server itwar se ginta hai (0), hum peer se: 7 qatarein, 24 khane. */
export function gridOf(slots: Insights['hours']['slots']): number[][] {
  const grid = WEEK.map(() => Array<number>(24).fill(0));
  for (const { day, hour, n } of slots) grid[(day + 6) % 7]![hour] = n;
  return grid;
}
/** Sab se zyada kab: din, aur woh teen ghante jin mein sab se zyada likha gaya. Bohat kam data ho to kuch nahi kehte. */
export function busiest(grid: number[][]): { day: string; from: number } | null {
  const days = grid.map((r) => r.reduce((a, b) => a + b, 0));
  if (days.reduce((a, b) => a + b, 0) < 30) return null;
  const hours = Array.from({ length: 24 }, (_, h) => [0, 1, 2].reduce((t, k) => t + grid.reduce((n, r) => n + r[(h + k) % 24]!, 0), 0));
  return { day: WEEK[days.indexOf(Math.max(...days))]!, from: hours.indexOf(Math.max(...hours)) };
}
/** Aik jaisi cheezein jor kar, bari se chhoti; baqi sab "Other" mein. */
export function ranksOf(list: { name: string; n: number }[], most = 5): { name: string; n: number }[] {
  const by = new Map<string, number>();
  for (const { name, n } of list) by.set(name, (by.get(name) ?? 0) + n);
  const all = [...by].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  if (all.length <= most) return all;
  return [...all.slice(0, most - 1), { name: 'Other', n: all.slice(most - 1).reduce((t, r) => t + r.n, 0) }];
}
export const partText = (n: number, of: number) => { const p = of ? (n / of) * 100 : 0; return p > 0 && p < 1 ? 'less than 1%' : `${Math.round(p)}%`; };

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

// ---------- server ki hadein ----------
export type Limit = 'messageDays' | 'storageMb' | 'userMb' | 'accounts';
const LIMITS: Record<Limit, string> = { messageDays: 'Messages stay', storageMb: 'Space for everyone', userMb: 'Space for each person', accounts: 'Accounts' };
export const limitText = (key: Limit, v: number) => (key === 'messageDays' ? (v ? count(v, 'day') : 'no end') : key === 'accounts' ? number(v) : sizeText(v * MB));

// ---------- kis ne kya kiya ----------
/** Rokne ke sath likha hua: kitne din, aur kyun. */
export function termsOf(l: LogLine): string | null {
  if (l.what === 'settings') { try { const { key, from, to } = JSON.parse(l.more!) as { key: Limit; from: number; to: number }; return `${LIMITS[key]}: from ${limitText(key, from)} to ${limitText(key, to)}`; } catch { return null; } }
  if (!l.more || !['suspend', 'block-ip', 'unblock-ip', 'seen', 'export'].includes(l.what)) return null;
  try {
    if (l.what === 'export') {
      const { what, rows, format } = JSON.parse(l.more) as { what: string; rows: number; format: string };
      return `${Object.hasOwn(FILES, what) ? FILES[what] : what}, ${format === 'xlsx' ? 'Excel' : format.toUpperCase()}${rows ? `, ${count(rows, 'row')}` : ''}`;
    }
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
/** Nikali hui files ke naam. */
export const FILES: Record<string, string> = { accounts: 'Accounts', account: 'One account', activity: 'Activity log', security: 'Security log', 'server-log': 'Server log', emails: 'Emails', report: 'Server report', chart: 'Chart' };
const DID: Record<string, (l: LogLine) => string> = {
  note: () => 'wrote a note about', 'note-gone': () => 'deleted a note about', 'cancel-invite': () => 'cancelled an invite link',
  suspend: () => 'suspended', allow: () => 'allowed again', 'log-out': () => 'logged out', dismiss: () => 'dismissed a report about', 'report-again': () => 'opened a report again, about',
  'bug-fixed': () => 'marked a problem as fixed, reported by', 'bug-closed': () => 'closed a problem, reported by', 'bug-again': () => 'opened a problem again, reported by', 'bug-reply': () => 'answered a problem, reported by', 'bug-join': () => 'put a problem together with another, reported by', 'bug-apart': () => 'separated a problem again, reported by',
  'crash-fixed': () => 'marked a crash as fixed', 'crash-again': () => 'opened a crash again', 'crash-delete': () => 'deleted a crash', remove: () => 'deleted the account',
  'cancel-invites': () => 'cancelled the unused invite links', 'join-mode': (l) => (l.more === 'open' ? 'let anyone create an account' : 'limited new accounts to invite links'),
  announce: () => 'published an announcement', 'announce-end': () => 'removed the announcement', backup: () => 'started a backup', settings: () => 'changed a limit of the server', export: () => 'downloaded a file',
  'block-ip': () => 'blocked an internet address', 'unblock-ip': () => 'unblocked an internet address', seen: (l) => (l.target ? 'marked an alert as seen, about' : 'marked an alert as seen'), 'show-email': () => 'opened the email address of',
  role: (l) => (l.more === 'admin' || l.more === 'moderator' ? `gave the ${ROLES[l.more]} role to` : 'took away the role of'), 'hand-over': () => 'handed the server over to',
};
/** Report ka anjaam. */
export const endText = ({ how, days }: Pick<DoneReport, 'how' | 'days'>) => (how === 'suspended' ? (days ? `Suspended for ${count(days, 'day')}` : 'Suspended until allowed again') : 'Dismissed');
/** Is account ki pehle ki reports aik nazar mein: None. 1, dismissed. 3, 1 suspended. */
export function earlierText(list: Pick<DoneReport, 'how'>[]) {
  const held = list.filter((r) => r.how === 'suspended').length;
  return !list.length ? 'None' : `${number(list.length)}, ${!held ? 'dismissed' : held === list.length ? 'suspended' : `${number(held)} suspended`}`;
}
export const didText = (l: LogLine) => (Object.hasOwn(DID, l.what) ? DID[l.what]!(l) : l.what);
/** Khane; kaunsa kaam kis mein aata hai, yeh server jaanta hai (portal.js). */
export const KINDS = { all: 'Everything', accounts: 'Accounts', reports: 'Reports', bugs: 'Bugs', roles: 'Roles', security: 'Security', server: 'Server', exports: 'Downloads' };
export type Kind = keyof typeof KINDS;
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
