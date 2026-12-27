// Overview aur report ke number: aik hi jagah se, taake safhe par aur PDF mein kabhi farq na ho. Koi DOM nahi.
import { deviceName } from '../lib/format';
import { placeText } from '../lib/watch';
import type { About } from '../types';
import { agoText, busiest, changeOf, count, DAY, GB, gridOf, hourText, number, RANGES, ranksOf, sizeText, slotsBefore, slotsFor, spanText, sumIn, valuesFor, type Range } from './facts';
import type { GraphBlock, HeatBlock, RanksBlock, Series } from './paper';
import type { Data, Day, Insights } from './server';

export type Metric = 'active' | 'messages' | 'joined' | 'space';
export interface Measured { name: string; n: number; big(n: number): string; small: string; by: number | null; say: string; block: GraphBlock }
const total = (list: (number | null)[]) => list.reduce<number>((n, v) => n + (v ?? 0), 0);
export const allDays = (data: Data): Day[] => (data.day ? [...data.days, data.day] : data.days);
const than = (by: number | null, range: Range) => (by === null ? '' : by === 0 ? ` That is the same as the ${RANGES[range]} before.` : ` That is ${Math.abs(by)}% ${by > 0 ? 'more' : 'less'} than the ${RANGES[range]} before.`);

export function measure(data: Data, range: Range): Record<Metric, Measured> {
  const { today, joins } = data;
  const days = allDays(data);
  const [slots, old] = [slotsFor(range, today), slotsBefore(range, today)];
  const span = `last ${RANGES[range]}`;
  const each = range === 'quarter' ? 'By week' : range === 'year' ? 'By month' : 'By day';
  const daily = range === 'week' || range === 'month';
  /** Pehle ka muqabla: sirf jab us poore waqt ki ginti maujood ho. */
  const withBefore = (name: string, now: (number | null)[], before: (number | null)[]): Series[] => [{ name, values: now, look: 'main' }, ...(before.every((v) => v !== null) ? [{ name: 'Before', values: before.slice(0, slots.length), look: 'before' as const }] : [])];
  const graph = (title: string, note: string, bars: boolean, series: Series[], unit: 'number' | 'size' = 'number'): GraphBlock => ({ kind: 'graph', title, note, bars, slots, series, unit, open: unit === 'number' });
  const active = valuesFor(slots, days, 'active', 'average', today), messages = valuesFor(slots, days, 'messages', 'sum', today), space = valuesFor(slots, days, 'space', 'last', today);
  const joined = sumIn(slots, joins);
  const full = days.filter((d) => d.day >= slots[0]!.from && d.day < today); // aaj adhoora hai: ausat mein nahi
  const usual = full.length ? Math.round(full.reduce((n, d) => n + d.active, 0) / full.length) : (data.day?.active ?? 0);
  const [byActive, byMessages] = [changeOf(days, 'active', range, today), changeOf(days, 'messages', range, today)];
  const sent = total(messages), fresh = total(joined), used = data.files + data.text;
  const top = full.reduce<Day | null>((a, d) => (!a || d.active > a.active ? d : a), null);
  const first = space.find((v) => v !== null) ?? used;
  const grew = used - first;
  const left = data.most - Math.max(data.files, data.text);
  const nice = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return {
    active: { name: 'Active people', n: usual, big: number, small: full.length ? 'on a usual day' : 'so far today', by: byActive,
      say: !full.length ? 'Counting starts today. Tomorrow this shows a usual day.' : `On a usual day ${count(usual, 'person').replace('persons', 'people')} ${usual === 1 ? 'opens' : 'open'} Enclave.${than(byActive, range)}${top && top.active > usual ? ` The most was ${number(top.active)}, on ${nice(top.day)}.` : ''}`,
      block: graph('People active', `${daily ? 'Each day' : 'Average per day'}, ${span}`, false, withBefore('Active people', active, valuesFor(old, days, 'active', 'average', today))) },
    messages: { name: 'Messages', n: sent, big: number, small: 'counted, never read', by: byMessages,
      say: sent ? `${number(sent)} ${sent === 1 ? 'message was' : 'messages were'} sent in the last ${RANGES[range]}.${than(byMessages, range)}` : `No messages were sent in the last ${RANGES[range]}.`,
      block: graph('Messages sent', `${each}, ${span}`, true, withBefore('Messages', messages, valuesFor(old, days, 'messages', 'sum', today))) },
    joined: { name: 'New accounts', n: fresh, big: number, small: `${number(data.counts.all)} in total`, by: null,
      say: `${fresh ? `${count(fresh, 'new account')}` : 'No new accounts'} in the last ${RANGES[range]}. There ${data.counts.all === 1 ? 'is' : 'are'} ${number(data.counts.all)} now, and room for ${number(Math.max(0, data.maxUsers - data.counts.all))} more.`,
      block: graph('New accounts', `${each}, ${span}`, true, [{ name: 'New accounts', values: joined, look: 'main' }]) },
    space: { name: 'Space used', n: used, big: sizeText, small: 'files and messages', by: null,
      say: `Files and messages take ${sizeText(used)}${Math.abs(grew) > 1_048_576 ? `, ${sizeText(Math.abs(grew))} ${grew > 0 ? 'more' : 'less'} than at the start of this period` : ''}. ${sizeText(Math.max(0, left))} can still be added.`,
      block: graph('Space used', `Files and messages, ${span}`, false, [{ name: 'Space', values: space, look: 'main' }], 'size') },
  };
}

// ---------- logins, ghante, browser, mulk ----------
export function loginGraph(insights: Insights, data: Data, range: Range): { block: GraphBlock; say: string } | null {
  if (!insights.logins) return null;
  const short = range === 'week' ? 'week' : 'month'; // log 30 din rehta hai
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
  list.push({ name: 'Space limit', say: `${Math.round(full * 100)}% used`, state: full > 0.9 ? 'bad' : 'good', href: page });
  if (server) list.push({ name: 'Running for', say: spanText(Date.now() - server.started), state: 'good', href: '#monitor' });
  list.push({ name: 'Version', say: newer ? `${newer} is out` : version, state: newer ? 'off' : 'good', href: page });
  return list.sort((a, b) => Number(b.state === 'bad') - Number(a.state === 'bad'));
}
