// Server se baat, aur us ke jawab ki shakal.
import * as crypt from '../lib/crypto';
import { pins } from '../lib/local';
import { session } from '../lib/session';
import type { Watched } from '../lib/watch';
import type { Announcement, BugFacts, BugPlace, NewsKind, Role, Sealed } from '../types';

export interface Page<T> { rows: T[]; total: number; size: number; people?: string[] }
export interface Block { ip: string; until: number; ts: number; who: string; why: string | null }
export interface ServerLine { id: number; ts: number; last: number; n: number; level: 'error' | 'warning' | 'info'; area: string; text: string }
export interface MailLine { id: number; ts: number; kind: string; username: string | null; address: string; why: string | null } // why khaali: chali gayi
export type Alert = { key: string; last: number } & (
  | { kind: 'ip'; ip: string; place: string | null; n: number; accounts: number; first: number }
  | { kind: 'account'; username: string; n: number; places: number; first: number }
  | { kind: 'team'; username: string; what: string; ip: string; place: string | null; device: string | null });
export interface Account { username: string; name: string; role: Role | null; joined: number | null; activity: 'week' | 'month' | 'old' | 'hidden' | null; bytes: number; suspended: boolean; until: number | null; why: string | null; noted: boolean; mail?: boolean | string }
/** done khaali: abhi khuli hai. how: kya faisla hua, "again": band hone ke baad dobara kholi gayi. days khaali: jab tak ijazat na mile. */
export interface DoneReport { id: number; username: string; reporter: string; reason: string; ts: number; taken: string | null; done: number | null; done_by: string | null; how: 'dismissed' | 'suspended' | 'again' | null; days: number | null; why: string | null }
export interface Report extends DoneReport { role: Role | null; suspended: boolean; until: number | null }
export interface BugLine { id: number; username: string; place: BugPlace; text: string; device: BugFacts | null; state: 'new' | 'doing' | 'fixed' | 'closed'; taken: string | null; reply: string | null; ts: number; changed: number; done: number | null; seen: boolean; picture: boolean }
/** more: doosri reports jo isi masle ki hain. */
export interface BugGroup extends BugLine { more: BugLine[] }
export interface Crash { id: number; error: string; version: string; n: number; first: number; last: number; fixed: number | null; back: boolean }
export interface StaffNote { id: number; username: string; who: string; text: string; ts: number }
export interface Invite { id: string; by: string | null; expires: number }
export interface Day { day: string; active: number; messages: number; space: number }
/** Aik din ki calls ki ginti. Naam aur waqt server likhta hi nahi. relayed aur direct: app ne bataya ke awaz kis raste gayi. */
export interface CallDay { day: string; kind: 'two' | 'group'; answered: number; missed: number; declined: number; failed: number; seconds: number; relayed: number; direct: number }
export interface LogLine { id: number; ts: number; who: string; what: string; target: string | null; more: string | null }
export interface ServerState {
  join: 'open' | 'invite'; invites: Invite[]; announcement: Announcement | null;
  backup: number | null; // null: band. 0: abhi tak koi nahi bana
  backupDays: number; backingUp: boolean; backupFailed: boolean; logDays: number; messageDays: number;
  log: LogLine[]; logins: Watched[]; // sirf aakhri 8
  started: number; node: string;
  alerts: Alert[]; faults: number; blocks: Block[]; keepDays: number; myIp: string; oneAddress: boolean;
  calls?: { now: number; on: boolean; used: number; most: number; measured: boolean; checked: number | null; failed: { at: number; why: string } | null };
  mail?: { today: number; month: number; daily: number; monthly: number; failed: { at: number; why: string } | null } | null; // null: email band
}
/** Ghanti ki aik khabar. key: "report 12", "disk"... */
export interface BellItem { key: string; kind: NewsKind; at: number; seen: boolean; username?: string; text?: string; area?: string; back?: boolean; alert?: Alert }
export interface Data {
  role: Role; maxUsers: number; version: string; reports: Report[]; waiting: number; // waiting: kul reports, reports mein nayi 100
  counts: Record<'all' | 'staff' | 'fresh' | 'quiet' | 'suspended', number>; team: Account[]; newest: Account[]; heaviest: Account[];
  days: Day[]; day: Day | null; joins: { day: string; n: number }[]; today: string; // days: aaj se pehle ke din, day: aaj
  hours: Day[]; hourNow: Day | null; joinHours: { day: string; n: number }[]; hour: string; // wohi ginti har ghante ki, do din: day yahan 2026-12-30T21 jaisa hai
  callDays: CallDay[]; callsNow: CallDay[]; // aaj se pehle ke din, aur aaj
  files: number; text: number; most: number; mostEach: number; free: number | null; /** Sirf owner aur admin. */ memory: number | null;
  online: number; here: string[];
  server: ServerState | null; // moderator ko nahi milta
  bugs: { fresh: number; doing: number; crashes: number } | null; // yeh bhi nahi
  bell: BellItem[]; bellKinds: NewsKind[]; /** Phone par yeh nahi chahiye. */ bellOff: NewsKind[];
}

export interface LoginDay { day: string; good: number; bad: number }
/** Overview ke baqi graphs. logins moderator ko nahi milte. */
export interface Insights {
  hours: { days: number; slots: { day: number; hour: number; n: number }[] }; zone: number;
  logins: { days: LoginDay[]; devices: { device: string | null; n: number }[]; places: { place: string | null; n: number }[] } | null;
}
export interface Story {
  account: Account; reports: DoneReport[]; notes: StaffNote[]; files: { n: number; biggest: number };
  logins: { days: LoginDay[]; devices: { device: string | null; n: number; last: number }[]; addresses: { ip: string; place: string | null; n: number; last: number }[] } | null;
}

const SAY: Record<string, string> = {
  offline: 'Cannot reach the server. Check your connection and try again.', bad_password: 'Incorrect password.', too_many: 'Too many attempts. Try again in a few minutes.',
  no_user: 'This account no longer exists.', higher_role: 'You can only do this to someone with a lower role than yours.', not_allowed: 'Your role does not allow this.',
  is_suspended: 'This account is suspended. Allow it again first.', no_backup: 'Backups are turned off on this server.', too_long: 'This text is too long.',
  no_report: 'Someone else has already closed this report.', too_many_notes: 'This account has 50 notes. Delete an old one first.', not_admin: 'Your role does not allow this.',
  no_bug: 'This report is no longer here. The person may have deleted it.', no_picture: 'This picture is no longer here.', no_crash: 'This crash is no longer in the list.', same_bug: 'These two are already together.', bug_done: 'Someone else has already finished this one.', no_reason: 'Write why you are closing it.', no_text: 'Write an answer first.',
  bad_limit: 'One of these numbers cannot be used.', user_over_total: 'One person cannot have more space than everyone together.',
  bad_ip: 'This is not an internet address that can be blocked. It looks like 203.0.113.9 or 2001:db8:1:2::/64.', own_ip: 'This is your own address. Blocking it would keep you out too.',
  team_ip: 'Someone with the same role as yours or a higher one logs in from this address, so you cannot block it.', too_many_blocks: 'There are already 1,000 blocked addresses. Unblock some first.', no_email: 'This account has no email address.',
};
export class Problem extends Error { constructor(readonly code: string) { super(SAY[code] ?? 'Something went wrong. Please try again.'); } }
export async function api<T = unknown>(path: string, body?: object): Promise<T> {
  let res, data;
  try {
    res = await fetch(`/api/${path}`, { signal: AbortSignal.timeout(20_000), ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    data = await res.json();
  } catch { throw new Problem('offline'); }
  if (!res.ok) throw new Problem(data.error);
  return data;
}

/** Password server ko nahi jata: login ki tarah yahin us se key banti hai. */
export async function keyOf(username: string, password: string) {
  const { salt } = await api<{ salt: string }>('salt', { username });
  await crypt.ready;
  return crypt.loginKeys(password, salt).authKey;
}

/** Tasveerein yahin khulti hain, isi browser ki chaabi se: sirf un ki jo chat app mein bhi dikhti hain. Kuch ghalat ho to bas naam ke harf rehte hain. */
export async function openPhotos(username: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const saved = await session.load();
  if (saved?.username !== username) return out;
  const { people } = await api<{ people: { username: string; publicKey: string; profile: Sealed }[] }>('admin-photos');
  await crypt.ready;
  const known = pins.all(username);
  for (const [i, p] of people.entries()) {
    if (i % 20 === 19) await new Promise((go) => { setTimeout(go); }); // sainkron hon to bhi safha na ruke
    if (known[p.username] && known[p.username] !== p.publicKey) continue; // chat app bhi badli hui key wale ki photo nahi dikhati
    try {
      const photo = crypt.unseal(p.profile, { from: p.username, chat: 'profile' }, crypt.sharedKey(p.publicKey, saved.secretKey))?.photo;
      if (typeof photo === 'string') out.set(p.username, URL.createObjectURL(new Blob([Uint8Array.from(atob(photo), (c) => c.charCodeAt(0))], { type: 'image/jpeg' })));
    } catch { /* is ki tasveer nahi khuli */ }
  }
  return out;
}
