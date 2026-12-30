// Overview aur report ke number: aik hi jagah se, taake safhe par aur PDF mein kabhi farq na ho. Koi DOM nahi.
import { deviceName } from '../lib/format';
import { placeText } from '../lib/watch';
import type { About } from '../types';
import { agoText, alertText, busiest, changeOf, count, DAY, GB, gridOf, hourText, lengthText, number, RANGES, ranksOf, sizeText, slotsBefore, slotsFor, spanText, sumIn, valuesFor, type Range } from './facts';
import type { GraphBlock, HeatBlock, RanksBlock, Series } from './paper';
import type { BellItem, CallDay, Data, Day, Insights } from './server';

export type Metric = 'active' | 'messages' | 'calls' | 'joined' | 'space';
export interface Measured { name: string; n: number; big(n: number): string; small: string; by: number | null; say: string; block: GraphBlock }
const total = (list: (number | null)[]) => list.reduce<number>((n, v) => n + (v ?? 0), 0);
export const allDays = (data: Data): Day[] => (data.day ? [...data.days, data.day] : data.days);
/** Is period ki poori ginti aur "abhi": 24 ghanton ke liye ghante, baqi sab ke liye din. */
export const countedIn = (data: Data, range: Range): { days: Day[]; today: string; joins: Data['joins'] } => (range === 'day'
  ? { days: data.hourNow ? [...data.hours, data.hourNow] : data.hours, today: data.hour, joins: data.joinHours } : { days: allDays(data), today: data.today, joins: data.joins });
const than = (by: number | null, range: Range) => (by === null ? '' : by === 0 ? ` That is the same as the ${RANGES[range]} before.` : ` That is ${Math.abs(by)}% ${by > 0 ? 'more' : 'less'} than the ${RANGES[range]} before.`);

export function measure(data: Data, range: Range): Record<Metric, Measured> {
  const { days, today, joins } = countedIn(data, range);
  const [slots, old] = [slotsFor(range, today), slotsBefore(range, today)];
  const span = `last ${RANGES[range]}`;
  const each = { day: 'By hour', week: 'By day', month: 'By day', quarter: 'By week', year: 'By month' }[range];
  const one = range === 'day' ? 'hour' : 'day';
  const usually = range === 'day' ? 'in a usual hour' : 'on a usual day';
  /** Pehle ka muqabla: sirf jab us poore waqt ki ginti maujood ho. */
  const withBefore = (name: string, now: (number | null)[], before: (number | null)[]): Series[] => [{ name, values: now, look: 'main' }, ...(before.every((v) => v !== null) ? [{ name: 'Before', values: before.slice(0, slots.length), look: 'before' as const }] : [])];
  const graph = (title: string, note: string, bars: boolean, series: Series[], unit: 'number' | 'size' = 'number'): GraphBlock => ({ kind: 'graph', title, note, bars, slots, series, unit, open: unit === 'number' });
  const active = valuesFor(slots, days, 'active', 'average', today), messages = valuesFor(slots, days, 'messages', 'sum', today), space = valuesFor(slots, days, 'space', 'last', today);
  const joined = sumIn(slots, joins);
  const full = days.filter((d) => d.day >= slots[0]!.from && d.day < today); // aaj adhoora hai: ausat mein nahi
  const usual = full.length ? Math.round(full.reduce((n, d) => n + d.active, 0) / full.length) : (days.at(-1)?.active ?? 0);
  const [byActive, byMessages] = [changeOf(days, 'active', range, today), changeOf(days, 'messages', range, today)];
  const sent = total(messages), fresh = total(joined), used = data.files + data.text;
  const top = full.reduce<Day | null>((a, d) => (!a || d.active > a.active ? d : a), null);
  const first = space.find((v) => v !== null) ?? used;
  const grew = used - first;
  const left = data.most - Math.max(data.files, data.text);
  const nice = (day: string) => (range === 'day' ? slots.find((s) => s.from === day)!.label.replace('Today, ', 'today at ').replace(', ', ' at ') : `on ${new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`);
  const calls = callsOf(data, range);
  return {
    active: { name: 'Active people', n: usual, big: number, small: full.length ? usually : range === 'day' ? 'in this hour so far' : 'so far today', by: byActive,
      say: !full.length ? range === 'day' ? 'Counting starts with this hour. The next one shows a usual hour.' : 'Counting starts today. Tomorrow this shows a usual day.' : `${usually.replace(/^./, (c) => c.toUpperCase())} ${count(usual, 'person').replace('persons', 'people')} ${usual === 1 ? 'opens' : 'open'} Enclave.${than(byActive, range)}${top && top.active > usual ? ` The most was ${number(top.active)}, ${nice(top.day)}.` : ''}`,
      block: graph('People active', `${range === 'quarter' || range === 'year' ? 'Average per day' : `Each ${one}`}, ${span}`, false, withBefore('Active people', active, valuesFor(old, days, 'active', 'average', today))) },
    messages: { name: 'Messages', n: sent, big: number, small: 'counted, never read', by: byMessages,
      say: sent ? `${number(sent)} ${sent === 1 ? 'message was' : 'messages were'} sent in the last ${RANGES[range]}.${than(byMessages, range)}` : `No messages were sent in the last ${RANGES[range]}.`,
      block: graph('Messages sent', `${each}, ${span}`, true, withBefore('Messages', messages, valuesFor(old, days, 'messages', 'sum', today))) },
    calls: { name: 'Calls', n: calls.all, big: number, small: range === 'day' ? 'in the last 7 days' : 'counted, never who called', by: calls.by, say: calls.say,
      block: { ...calls.block, title: 'Calls', series: withBefore('Calls', calls.block.series[0]!.values, calls.before) } },
    joined: { name: 'New accounts', n: fresh, big: number, small: `${number(data.counts.all)} in total`, by: null,
      say: `${fresh ? `${count(fresh, 'new account')}` : 'No new accounts'} in the last ${RANGES[range]}. There ${data.counts.all === 1 ? 'is' : 'are'} ${number(data.counts.all)} now, and room for ${number(Math.max(0, data.maxUsers - data.counts.all))} more.`,
      block: graph('New accounts', `${each}, ${span}`, true, [{ name: 'New accounts', values: joined, look: 'main' }]) },
    space: { name: 'Space used', n: used, big: sizeText, small: 'files and messages', by: null,
      say: `Files and messages take ${sizeText(used)}${Math.abs(grew) > 1_048_576 ? `, ${sizeText(Math.abs(grew))} ${grew > 0 ? 'more' : 'less'} than at the start of this period` : ''}. ${sizeText(Math.max(0, left))} can still be added.`,
      block: graph('Space used', `Files and messages, ${span}`, false, [{ name: 'Space', values: space, look: 'main' }], 'size') },
  };
}

// ---------- calls ----------
const ENDS = { answered: 'Answered', missed: 'Nobody answered', declined: 'Declined', failed: 'Did not connect' } as const;
export interface CallKind { all: number; answered: number; seconds: number }
const none = (): CallKind => ({ all: 0, answered: 0, seconds: 0 });
/** Calls ki ginti har din ki hoti hai, ghante ki nahi: "24 hours" par bhi saat din. */
export const callRange = (range: Range): Exclude<Range, 'day'> => (range === 'day' ? 'week' : range);
export function callsOf(data: Data, wanted: Range) {
  const range = callRange(wanted), { today } = data;
  const rows: CallDay[] = [...data.callDays, ...data.callsNow];
  const days = [...rows.reduce((map, r) => {
    const d = map.get(r.day) ?? { day: r.day, all: 0, answered: 0, seconds: 0 };
    d.all += r.answered + r.missed + r.declined + r.failed; d.answered += r.answered; d.seconds += r.seconds;
    return map.set(r.day, d);
  }, new Map<string, { day: string } & CallKind>()).values()];
  const [slots, old] = [slotsFor(range, today), slotsBefore(range, today)];
  const inside = rows.filter((r) => r.day >= slots[0]!.from);
  const ends = { answered: 0, missed: 0, declined: 0, failed: 0 }, kinds = { two: none(), group: none() };
  let [relayed, direct] = [0, 0];
  for (const r of inside) {
    for (const how of Object.keys(ends) as (keyof typeof ends)[]) { ends[how] += r[how]; kinds[r.kind].all += r[how]; }
    kinds[r.kind].answered += r.answered; kinds[r.kind].seconds += r.seconds;
    relayed += r.relayed; direct += r.direct;
  }
  const seconds = kinds.two.seconds + kinds.group.seconds, all = kinds.two.all + kinds.group.all, { answered } = ends;
  const [every, talked, spent] = (['all', 'answered', 'seconds'] as const).map((k) => valuesFor(slots, days, k, 'sum', today));
  const by = changeOf(days, 'all', range, today);
  const each = { week: 'By day', month: 'By day', quarter: 'By week', year: 'By month' }[range];
  const note = `${each}, last ${RANGES[range]}`;
  const block: GraphBlock = { kind: 'graph', title: 'Calls and answers', note, bars: true, within: true, slots, series: [{ name: 'All calls', values: every!, look: 'pale' }, { name: 'Answered', values: talked!, look: 'main' }], unit: 'number', open: true };
  const lengths: GraphBlock = { kind: 'graph', title: 'Average length', note: `In minutes. ${note}`, bars: true, slots, series: [{ name: 'Minutes', values: talked!.map((n, i) => (n ? Math.round((spent![i]! / n / 60) * 10) / 10 : null)), look: 'main' }], unit: 'number', open: true, none: 'No calls' };
  const ended: RanksBlock = { ...ranks('How calls ended', `Last ${RANGES[range]}`, 'Result', (Object.keys(ENDS) as (keyof typeof ENDS)[]).map((k) => ({ name: ENDS[k], n: ends[k] })).sort((a, b) => b.n - a.n)) };
  return {
    all, answered, seconds, usual: answered ? seconds / answered : null, by, kinds, relayed, known: relayed + direct, block, lengths, ended, before: valuesFor(old, days, 'all', 'sum', today), since: days[0]?.day ?? today,
    say: all ? `${count(all, 'call')} in the last ${RANGES[range]}${by === null ? '' : by === 0 ? `, the same as in the ${RANGES[range]} before` : `, ${Math.abs(by)}% ${by > 0 ? 'more' : 'less'} than in the ${RANGES[range]} before`}. ${all === 1 ? answered ? 'It was answered.' : 'It was not answered.' : answered === all ? 'All of them were answered.' : `${number(answered)} of them ${answered === 1 ? 'was' : 'were'} answered.`}` : `No calls in the last ${RANGES[range]}.`,
    sayLength: answered ? `On average a call lasts ${lengthText(seconds / answered)}. All of them together: ${lengthText(seconds)}.` : 'Nobody has talked in this time.',
  };
}

// ---------- logins, ghante, browser, mulk ----------
export function loginGraph(insights: Insights, data: Data, range: Range): { block: GraphBlock; say: string } | null {
  if (!insights.logins) return null;
  const short = range === 'day' || range === 'week' ? 'week' : 'month'; // log 30 din rehta hai
  const slots = slotsFor(short, data.today);
  const { days } = insights.logins;
  const [good, bad] = [sumIn(slots, days.map((d) => ({ day: d.day, n: d.good }))), sumIn(slots, days.map((d) => ({ day: d.day, n: d.bad })))];
  const [g, b] = [total(good), total(bad)];
  return { block: { kind: 'graph', title: 'Logins', note: `By day, last ${RANGES[short]}`, bars: true, slots, series: [{ name: 'Logins', values: good, look: 'main' }, { name: 'Wrong passwords', values: bad, look: 'bad' }], unit: 'number', open: true },
    say: !g && !b ? `Nobody logged in during the last ${RANGES[short]}.` : `${count(g, 'login')} and ${count(b, 'wrong password')}. ${b > Math.max(15, g) ? 'That is a lot of wrong ones: look at the security log.' : 'That looks normal.'}` };
}
export function heatOf({ hours, zone }: Insights): { block: HeatBlock; say: string } {
  const grid = gridOf(hours.slots);
  const top = busiest(grid);
  const other = zone !== -new Date().getTimezoneOffset();
  return { block: { kind: 'heat', title: 'Busy hours', note: `Messages by day and hour, last ${count(hours.days, 'day')}${other ? ', in the time of the server' : ''}`, grid },
    say: top ? `Most messages are sent between ${hourText(top.from)} and ${hourText((top.from + 3) % 24)}. ${top.day} is the busiest day. Quiet hours are the best time for an update.` : 'There are not enough messages yet to see a pattern.' };
}
const ranks = (title: string, note: string, label: string, rows: RanksBlock['rows'], unit: RanksBlock['unit'] = 'number'): RanksBlock => ({ kind: 'ranks', title, note, label, rows, unit });
export const browsersOf = (i: Insights) => i.logins && ranks('Browsers', 'Logins in the last 30 days', 'Browser', ranksOf(i.logins.devices.map((d) => ({ name: deviceName(d.device), n: d.n }))));
/** Phone se kitne logins, computer se kitne. Jis ka pata nahi woh ginti mein nahi. null: abhi kuch nahi. */
export function phonesOf(i: Insights): number | null {
  let [phones, all] = [0, 0];
  for (const { device, n } of i.logins?.devices ?? []) {
    const name = deviceName(device);
    if (/ on (Android|iOS)$|^(Android|iOS)$/.test(name)) phones += n; else if (!/ on (Windows|macOS|Linux|ChromeOS)$|^(Windows|macOS|Linux|ChromeOS)$/.test(name)) continue;
    all += n;
  }
  return all ? phones / all : null;
}
export const placesOf = (i: Insights) => i.logins && ranks('Countries', 'Logins in the last 30 days', 'Country', ranksOf(i.logins.places.map((p) => ({ name: placeText(p.place) ?? 'Not known', n: p.n }))));
export const heaviestOf = (data: Data): RanksBlock => {
  const rest = data.files - data.heaviest.reduce((n, a) => n + a.bytes, 0);
  return ranks('Most space used', 'Size of the files they sent', 'Person', [...data.heaviest.map((a) => ({ name: a.name, n: a.bytes })), ...(rest > 0 ? [{ name: 'Everyone else', n: rest }] : [])], 'size');
};

// ---------- server ka haal ----------
export interface Sign { name: string; say: string; state: 'good' | 'bad' | 'off'; href?: string }
/** Aik nazar mein. Jo theek nahi woh sab se upar. */
export function signsOf({ waiting, server, files, text, most, free, version }: Data, about: About | null): Sign[] {
  const full = Math.max(files, text) / most;
  const newer = about?.update ? about.releases[0]?.version : undefined;
  const list: Sign[] = [{ name: 'Reports', say: waiting ? `${number(waiting)} to review` : 'Nothing waiting', state: waiting ? 'bad' : 'good', href: '#reports' }];
  if (server) {
    const { backup, backupFailed, backingUp } = server;
    const late = backup !== null && backup < Date.now() - 2 * DAY;
    list.push({ name: 'Backup', href: '#server', ...(backup === null ? { say: 'Turned off', state: 'off' } : backingUp ? { say: 'Being made now', state: 'good' } : backupFailed ? { say: 'The last one did not finish', state: 'bad' } : { say: backup ? agoText(backup) : 'None yet', state: late ? 'bad' : 'good' }) });
  }
  const page = server ? '#server' : undefined;
  if (server?.mail) {
    const { today, daily, month, monthly, failed } = server.mail;
    const spent = (!!daily && today >= daily - 20) || (!!monthly && month >= monthly - 20);
    list.push({ name: 'Emails today', href: '#emails', ...(failed ? { say: 'The last one was not sent', state: 'bad' } : { say: daily ? `${number(today)} of ${number(daily)}` : number(today), state: spent ? 'bad' : 'good' }) });
  }
  if (server) list.push({ name: 'Errors in the last day', say: number(server.faults), state: server.faults ? 'bad' : 'good', href: '#log' });
  if (free !== null) list.push({ name: 'Disk', say: `${sizeText(free)} free`, state: free < GB ? 'bad' : 'good', href: page });
  if (server?.calls?.on) {
    const { used, most: top, failed } = server.calls;
    list.push({ name: 'Calls relay', href: '#server', ...(failed ? { say: 'Cloudflare did not answer', state: 'bad' } : { say: `${(used / 1e9).toFixed(1).replace('.0', '')} of ${number(top / 1e9)} GB`, state: used >= top * 0.9 ? 'bad' : 'good' }) });
  }
  list.push({ name: 'Space limit', say: `${Math.round(full * 100)}% used`, state: full > 0.9 ? 'bad' : 'good', href: page });
  if (server) list.push({ name: 'Running for', say: spanText(Date.now() - server.started), state: 'good', href: '#monitor' });
  list.push({ name: 'Version', say: newer ? `${newer} is out` : version, state: newer ? 'off' : 'good', href: page });
  return list.sort((a, b) => Number(b.state === 'bad') - Number(a.state === 'bad'));
}

// ---------- kis cheez ko dekhna hai ----------
export interface Need { key: string; tone: 'bad' | 'note'; title: string; note: string; ts: number | null; href: string; /** Itni cheezein is aik qatar mein. */ n: number }
/** Jo kaam team ka intezar kar raha hai, aik jagah: ghanti, server ki kharabi, reports, bugs. Khatra pehle, phir naya pehle. */
export function needsOf(data: Data, signs: Sign[], me: string, nameOf: (u: string) => string): Need[] {
  const list: Need[] = (data.server?.alerts ?? []).map((a) => {
    const [title, more] = alertText(a, me, nameOf, a.kind === 'team' ? deviceName(a.device) : '');
    return { key: a.key, tone: a.kind === 'team' ? 'note' : 'bad', title, note: more.split('. ')[0]!, ts: a.last, href: '#security', n: 1 };
  });
  for (const s of signs) if (s.state === 'bad' && s.name !== 'Reports') list.push({ key: `sign ${s.name}`, tone: 'bad', title: s.name, note: s.say, ts: null, href: s.href ?? '#overview', n: 1 });
  for (const r of data.reports) list.push({ key: `report ${r.id}`, tone: 'note', title: `${nameOf(r.username)} was reported`, note: r.taken ? `${r.taken === me ? 'You are' : `${nameOf(r.taken)} is`} on it` : r.reason, ts: r.ts, href: '#reports', n: 1 });
  const { fresh = 0, crashes = 0 } = data.bugs ?? {};
  if (fresh) list.push({ key: 'bugs', tone: 'note', title: count(fresh, 'new bug report'), note: 'Problems people wrote about', ts: null, href: '#bugs', n: fresh });
  if (crashes) list.push({ key: 'crashes', tone: 'note', title: count(crashes, 'crash', 'crashes'), note: 'The app stopped working for someone', ts: null, href: '#crashes', n: crashes });
  return list.sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad') || (b.ts ?? Infinity) - (a.ts ?? Infinity) || 0);
}

// ---------- ghanti ----------
/** Aik khabar ke lafz, aur dabane par kahan jana hai. */
export function bellOf({ key, kind, username, text = '', area, back, alert }: BellItem, me: string, nameOf: (u: string) => string): { title: string; note: string; tone: 'bad' | 'warn'; href: string } {
  const who = username ? nameOf(username) : '';
  const id = key.split(' ')[1];
  if (kind === 'reports') return { title: `${who} was reported`, note: text, tone: 'warn', href: `#reports?id=${id}` };
  if (kind === 'bugs') return { title: text, note: `Bug report from ${who}`, tone: 'warn', href: `#bugs?id=${id}` };
  if (kind === 'crashes') return { title: back ? 'A fixed crash came back' : 'The app crashed for someone', note: text, tone: 'warn', href: `#crashes?id=${id}` };
  if (alert) {
    const [title, more] = alertText(alert, me, nameOf, alert.kind === 'team' ? deviceName(alert.device) : '');
    return { title, note: more.split('. ')[0]!.replace(/, (just now|[^,]* ago)$/, ''), tone: 'bad', href: '#security' }; // waqt qatar ke aakhir mein alag likha hai
  }
  if (key === 'disk') return { title: 'The disk is almost full', note: 'Less than 1 GB is free', tone: 'bad', href: '#server' };
  if (key === 'space') return { title: 'The space limit is almost reached', note: 'Files and messages have used 90% of it', tone: 'bad', href: '#server' };
  return { title: area === 'backup' ? 'The backup did not finish' : 'The server had an error', note: text, tone: 'bad', href: area === 'backup' ? '#server' : '#log' };
}
