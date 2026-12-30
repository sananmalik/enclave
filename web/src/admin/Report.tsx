// Poore server ki report: upar chuno kya jaye, dayein taraf wohi banti hui dikhe.
import { useState } from 'react';
import { deviceName } from '../lib/format';
import { ipText, placeText, whatOf, type Watched } from '../lib/watch';
import { ACTIVE, didText, number, RANGES, ROLES, termsOf, timeText, type Range } from './facts';
import { browsersOf, callsOf, heatOf, heaviestOf, loginGraph, measure, placesOf, signsOf } from './numbers';
import { unitText, type Block, type Paper, type TableBlock } from './paper';
import { every, SaveDialog } from './Save';
import type { Account, Data, Insights, LogLine } from './server';
import { useAbout } from './ServerPage';
import { nameOf, useKept } from './store';
import { Tabs, useDesk } from './ui';

const PARTS: Record<string, [name: string, admins: boolean]> = {
  summary: ['Summary', false], people: ['Main graphs', false], calls: ['Calls', false], hours: ['Busy hours', false], logins: ['Logins', true], space: ['Space', false], health: ['Server health', false],
  accounts: ['All accounts', false], activity: ['Team activity', true], security: ['Security log', true],
};
const table = (title: string, note: string, columns: TableBlock['columns'], rows: TableBlock['rows']): TableBlock => ({ kind: 'table', title, note, columns, rows });
export const accountTable = (list: Account[]) => table('Accounts', `${number(list.length)} by name`, [{ label: 'Name' }, { label: 'Username' }, { label: 'Role' }, { label: 'Created', kind: 'day' }, { label: 'Last active' }, { label: 'Files', kind: 'size' }],
  list.map((a) => [a.name, a.username, a.role ? ROLES[a.role] : 'Member', a.joined, a.suspended ? 'Suspended' : a.activity ? ACTIVE[a.activity] : 'Not known', a.bytes]));
export const activityTable = (list: LogLine[], title = 'What the team did') => table(title, 'Newest first', [{ label: 'When', kind: 'time' }, { label: 'Who' }, { label: 'What' }, { label: 'Account' }, { label: 'Details' }],
  list.map((l) => [l.ts, nameOf(l.who), didText(l), l.target, l.what === 'announce' ? l.more : termsOf(l)]));
export const securityTable = (list: Watched[], title = 'Security log') => table(title, 'Newest first', [{ label: 'When', kind: 'time' }, { label: 'What' }, { label: 'Account' }, { label: 'Address' }, { label: 'Browser' }],
  list.map((r) => [r.ts, whatOf(r)[0], r.username ?? '', [ipText(r.ip!), placeText(r.place)].filter(Boolean).join(', '), deviceName(r.device)]));

export function ReportDialog({ insights, range: first, close }: { insights: Insights | null; range: Range; close(): void }) {
  const { data, by } = useDesk();
  const about = useAbout();
  const [range, setRange] = useState(first);
  const [kept, keep] = useKept<string[]>('report', ['summary', 'people', 'calls', 'hours', 'logins', 'space', 'health']);
  const may = Object.entries(PARTS).filter(([, [, admins]]) => !admins || data.server);
  const on = new Set(kept.filter((k) => may.some(([id]) => id === k)));
  const paper = (lists: { accounts: Account[]; activity: LogLine[]; security: Watched[] }): Paper => ({ title: 'Server report', lines: [`${location.host}, last ${RANGES[range]}`, by()], blocks: may.flatMap(([id]) => (on.has(id) ? partOf(id, data, insights, range, about, lists) : [])) });
  const some = { accounts: data.newest, activity: data.server?.log ?? [], security: data.server?.logins ?? [] };
  return (
    <SaveDialog what="report" name="report" title="Server report" formats={['pdf', 'xlsx']} rows={0} preview={paper(some)} close={close}
      picks={{ label: 'What goes in', options: may.map(([id, [name]]) => [id, name]), on, set: (s) => keep([...s]) }}
      whole={async (format, said) => {
        const most = format === 'pdf' ? 500 : 20_000; // report mein lambi fehrist: Excel mein poori
        const lists = {
          accounts: on.has('accounts') ? await every<Account>('admin-accounts', { sort: 'name' }, format === 'pdf' ? 2000 : most, said) : [],
          activity: on.has('activity') ? await every<LogLine>('admin-activity', {}, most, said) : [], security: on.has('security') ? await every<Watched>('admin-security', {}, most, said) : [],
        };
        return { paper: paper(lists), rows: lists.accounts.length + lists.activity.length + lists.security.length };
      }}>
      <Tabs id="report-range" label="Period" value={range} onChange={setRange} options={Object.entries(RANGES) as [Range, string][]} />
    </SaveDialog>
  );
}
function partOf(id: string, data: Data, insights: Insights | null, range: Range, about: Parameters<typeof signsOf>[1], lists: { accounts: Account[]; activity: LogLine[]; security: Watched[] }): Block[] {
  const m = measure(data, range);
  if (id === 'summary') return [{ kind: 'tiles', tiles: Object.values(m).map((x) => ({ name: x.name, value: x.big(x.n), note: x.by === null ? x.small : x.by === 0 ? 'same as before' : `${Math.abs(x.by)}% ${x.by > 0 ? 'more' : 'less'} than before` })) }];
  if (id === 'people') return [m.active.block, m.messages.block, m.joined.block];
  if (id === 'calls') { const c = callsOf(data, range); return [c.block, c.lengths, c.ended]; }
  if (id === 'hours') return insights ? [heatOf(insights).block] : [];
  if (id === 'logins') return insights?.logins ? [loginGraph(insights, data, range)!.block, browsersOf(insights)!, placesOf(insights)!] : [];
  if (id === 'space') return [m.space.block, heaviestOf(data)];
  if (id === 'health') return [table('Server health', `On ${timeText(Date.now())}`, [{ label: 'What' }, { label: 'State' }, { label: 'Needs attention' }], [...signsOf(data, about).map((s) => [s.name, s.say, s.state === 'bad' ? 'Yes' : 'No']), ['Space for files and messages', unitText(data.most, 'size'), 'No']])];
  return [id === 'accounts' ? accountTable(lists.accounts) : id === 'activity' ? activityTable(lists.activity) : securityTable(lists.security)];
}
