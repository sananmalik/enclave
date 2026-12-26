import { useState } from 'react';
import { clockText, didText, KINDS, termsOf, timeText } from './facts';
import type { LogLine } from './server';
import { Button, Card, Empty, Face, saveCsv, Tabs, useDesk } from './ui';

export function Line({ line }: { line: LogLine }) {
  const { data: { accounts } } = useDesk();
  const more = line.what === 'announce' ? line.more : termsOf(line);
  const name = (u: string) => accounts.find((a) => a.username === u)?.name ?? u;
  return <span className="person"><Face username={line.who} name={name(line.who)} /><span className="who"><span><strong dir="auto">{name(line.who)}</strong> {didText(line)}{line.target && <> <strong>{line.target}</strong></>}</span>{more && <small dir="auto">{more}</small>}</span></span>;
}
const dayName = (ts: number) => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : new Date(ts).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
export function Activity() {
  const { data } = useDesk();
  const { log, logDays } = data.server!;
  const [kind, setKind] = useState('all');
  const [who, setWho] = useState('');
  const people = [...new Set(log.map((l) => l.who))].sort();
  const list = log.filter((l) => (kind === 'all' || KINDS[kind]![1].includes(l.what)) && (!who || l.who === who));
  const days = new Map<string, LogLine[]>();
  for (const l of list) { const day = dayName(l.ts); days.set(day, [...(days.get(day) ?? []), l]); }
  return (
    <>
      <div className="bar"><Tabs id="kind" label="Kind" value={kind} onChange={setKind} options={Object.entries(KINDS).map(([id, [label]]) => [id, label])} />
        <select id="who" aria-label="Done by" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Done by anyone</option>{people.map((p) => <option key={p}>{p}</option>)}</select>
        <Button id="log-csv" icon="save" disabled={!list.length} onClick={() => saveCsv('activity', [['When', 'Who', 'What', 'Account', 'Details'], ...list.map((l) => [timeText(l.ts), l.who, didText(l), l.target, l.what === 'announce' ? l.more : termsOf(l)])])}>Download CSV</Button></div>
      {[...days].map(([day, lines]) => <Card key={day} title={day}><ul className="rows log">{lines.map((l) => <li key={l.id}><Line line={l} /><time className="soft" dateTime={new Date(l.ts).toISOString()}>{clockText(l.ts)}</time></li>)}</ul></Card>)}
      {!list.length && <Card><Empty icon="activity" title={log.length ? 'Nothing matches' : 'Nothing yet'}>{log.length ? 'Choose another kind or person.' : 'Everything done on this page is listed here, with who did it and when.'}</Empty></Card>}
      <p className="soft foot">The log keeps {logDays} days and shows the latest 500 entries. Nobody can edit it here.</p>
    </>
  );
}
