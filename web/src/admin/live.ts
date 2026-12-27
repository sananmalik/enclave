// Live monitor ka hisaab: server ke namoonon se number, graph aur saaf jumle. Koi DOM nahi: test/admin.test.ts isay seedha jaanchta hai.
import { clockText, count, number, spanText } from './facts';
import type { GraphBlock, Series } from './paper';

/** [waqt, Enclave ka cpu, poore computer ka cpu, Enclave ki memory, computer ki memory, requests, ghaltiyan, aam jawab ms, sust jawab ms, connections] */
export type Point = [number, number | null, number | null, number, number, number, number, number | null, number | null, number];
export interface Live { every: number; cores: number; total: number; points: Point[]; slow: { name: string; n: number; usual: number; most: number }[]; started: number; online: number }
export const SPANS = { ten: '10 minutes', hour: '1 hour' };
export type Span = keyof typeof SPANS;
const HOUR = 3_600_000, KEEP = 720;

/** Naye namoone purane ke peeche. Server is dauran dobara chala ho to purane bekaar. */
export const joined = (old: Live | null, got: Live): Live => ({ ...got, points: old && old.started === got.started ? [...old.points, ...got.points.filter((p) => p[0] > (old.points.at(-1)?.[0] ?? 0))].slice(-KEEP) : got.points });

const some = (list: (number | null)[]) => list.filter((v) => v !== null);
const average = (list: (number | null)[]) => { const known = some(list); return known.length ? known.reduce((a, b) => a + b, 0) / known.length : null; };
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** Jis namoone mein zyada requests, us ka zyada wazan. */
const usualOf = (list: Point[]) => { const known = list.filter((p) => p[7] !== null); return known.length ? sum(known.map((p) => p[7]! * p[5])) / Math.max(1, sum(known.map((p) => p[5]))) : null; };
const most = (list: (number | null)[]) => { const known = some(list); return known.length ? Math.max(...known) : null; };

export const partOf = (n: number | null) => (n === null ? '–' : n > 0 && n < 0.01 ? 'under 1%' : `${Math.round(n * 100)}%`);
export const msText = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.0', '')} s` : `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} ms`);
/** Computer ki memory 1024 se ginte hain: 8 GB wala computer 8 GB hi dikhe. */
export const ramText = (n: number) => `${(n / 2 ** 30).toFixed(1).replace('.0', '')} GB`;

export interface Tile { id: string; name: string; value: string; note: string; bad: boolean; part?: number }
export interface Trouble { text: string; href?: string }
/** Pichhle aik minute ka haal. Lafz aur hadein wohi jo server khud log mein likhta hai (monitor.js). */
export function healthOf({ points, cores, total, every, online }: Live): { tiles: Tile[]; troubles: Trouble[] } {
  const minute = points.slice(-Math.round(60_000 / every)), last = points.at(-1)!;
  const [own, host] = [average(minute.map((p) => p[1])), average(minute.map((p) => p[2]))];
  const memory = last[4] / total;
  const [usual, slow] = [usualOf(minute), most(minute.map((p) => p[8]))];
  const [asked, errors] = [sum(points.map((p) => p[5])), sum(points.map((p) => p[6]))];
  const span = points.length >= KEEP ? 'the last hour' : `the last ${spanText(points.length * every).replace(/^1 (?=\w+$)/, '')}`;
  const busy = host !== null && host > 0.9, alone = own !== null && own * cores > 0.9, full = memory > 0.95, late = usual !== null && usual > 1000;
  const troubles: Trouble[] = [];
  if (busy) troubles.push({ text: `The computer is more than 90% busy, so answers may be slow. ${own !== null && own > host / 2 ? 'Most of it is Enclave.' : 'Most of it is not Enclave but another program on the same computer.'}` });
  else if (alone) troubles.push({ text: 'Enclave has been working without a pause for the last minute, so answers may be slow.' });
  if (full) troubles.push({ text: 'More than 95% of the memory of the computer is in use. If it runs out, the server may stop.' });
  if (late) troubles.push({ text: `Answers are slow: usually ${msText(usual)}. The table below shows which requests take the longest.` });
  if (errors) troubles.push({ text: `${count(errors, 'request')} failed in ${span} because of an error in the server.`, href: '#log' });
  return { troubles, tiles: [
    { id: 'cpu', name: 'Processor', value: partOf(host ?? own), note: host === null ? 'Enclave alone' : `Enclave uses ${partOf(own)}`, bad: busy || alone, part: host ?? own ?? 0 },
    { id: 'memory', name: 'Memory', value: partOf(memory), note: `${ramText(last[4])} of ${ramText(total)}`, bad: full, part: memory },
    { id: 'requests', name: 'Requests a minute', value: number(sum(minute.map((p) => p[5]))), note: `${number(asked)} in ${span}`, bad: false },
    { id: 'speed', name: 'Response time', value: usual === null ? '–' : msText(usual), note: slow === null ? 'No requests in the last minute' : `Slowest 5%: ${msText(slow)}`, bad: late },
    { id: 'errors', name: 'Errors', value: number(errors), note: `In ${span}`, bad: errors > 0 },
    { id: 'open', name: 'Connections', value: number(last[9]), note: `${count(online, 'person').replace('persons', 'people')} online`, bad: false },
  ] };
}

/** 10 minute: har namoona alag. 1 ghanta: har minute aik khana. Jis waqt server chal hi nahi raha tha wahan kuch nahi, sifar nahi. */
export function graphsOf({ points, every }: Live, span: Span): Record<'cpu' | 'memory' | 'requests' | 'speed', GraphBlock> {
  const end = points.at(-1)![0];
  const [slotMs, slots] = span === 'ten' ? [every, 600_000 / every] : [60_000, 60];
  const top = span === 'ten' ? end : Math.floor(end / slotMs) * slotMs;
  const boxes: Point[][] = Array.from({ length: slots }, () => []);
  for (const p of points) {
    const back = span === 'ten' ? Math.round((end - p[0]) / slotMs) : (top - Math.floor(p[0] / slotMs) * slotMs) / slotMs;
    if (back < slots) boxes[slots - 1 - back]!.push(p);
  }
  const clock = (ts: number) => (span === 'ten' ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : clockText(ts));
  const names = boxes.map((_, i) => { const ts = top - (slots - 1 - i) * slotMs; return { from: String(ts), to: String(ts), label: clock(ts), short: clockText(ts) }; });
  const line = (name: string, look: Series['look'], pick: (list: Point[]) => number | null): Series => ({ name, look, values: boxes.map((list) => (list.length ? pick(list) : null)) });
  const each = `${span === 'ten' ? `Every ${every / 1000} seconds` : 'Each minute'}, last ${span === 'ten' ? SPANS.ten : 'hour'}`;
  const graph = (title: string, note: string, unit: GraphBlock['unit'], series: Series[], more: Partial<GraphBlock> = {}): GraphBlock => ({ kind: 'graph', title, note, bars: false, slots: names, series, unit, beat: span === 'ten' ? 60_000 / every : 5, none: 'Not measured', ...more });
  const failed = line('Failed', 'bad', (l) => sum(l.map((p) => p[6])));
  return {
    cpu: graph('Processor', each, 'percent', [line('Enclave', 'main', (l) => average(l.map((p) => p[1]))), line('Whole computer', 'before', (l) => average(l.map((p) => p[2])))], { top: 1 }),
    memory: graph('Memory of Enclave', each, 'size', [line('Memory', 'main', (l) => l.at(-1)![3])]),
    requests: graph('Requests', each, 'number', [line('Requests', 'main', (l) => sum(l.map((p) => p[5]))), ...(failed.values.some(Boolean) ? [failed] : [])], { bars: true, within: true, open: span === 'hour' }),
    speed: graph('Response time', each, 'ms', [line('Usual', 'main', usualOf), line('Slowest 5%', 'before', (l) => most(l.map((p) => p[8])))], { none: 'No requests' }),
  };
}
/** Aam zubaan mein. Jo yahan nahi us ka asal naam hi dikhta hai. */
const ASKS: Record<string, string> = {
  me: 'Open the app', messages: 'Open a chat', send: 'Send a message', read: 'Mark as read', react: 'React to a message', edit: 'Edit a message', delete: 'Delete a message', files: 'Photos and files of a chat', storage: 'Manage storage',
  salt: 'Start a login', login: 'Log in', signup: 'Create an account', 'signup-code': 'Send a code for a new account', forgot: 'Reset a password', 'forgot-code': 'Send a code for a password', password: 'Change a password', devices: 'List of devices',
  find: 'Search for a person', profile: 'Save a profile', group: 'Create or change a group', stories: 'Open Stories', story: 'Post a story', walls: 'Open the walls', wall: 'Open a wall', note: 'Put a note on a wall', about: 'Look for a new version',
  admin: 'Portal: overview', 'admin-open': 'Portal: unlock', 'admin-accounts': 'Portal: accounts', 'admin-account': 'Portal: one account', 'admin-activity': 'Portal: activity log', 'admin-security': 'Portal: security log', 'admin-server-log': 'Portal: server log',
  'admin-mails': 'Portal: emails', 'admin-insights': 'Portal: graphs', 'admin-photos': 'Portal: photos', 'admin-settings': 'Portal: settings', 'backup-now': 'Portal: back up now',
};
export const askText = (name: string) => (Object.hasOwn(ASKS, name) ? ASKS[name]! : name);
export const isFull = (live: Live) => live.points.length * live.every >= HOUR;
