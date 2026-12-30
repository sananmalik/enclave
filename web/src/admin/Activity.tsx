import { useState } from 'react';
import { clockText, didText, KINDS, termsOf, type Kind } from './facts';
import { SaveButton, type Field } from './Save';
import type { LogLine, Page } from './server';
import { isGone, nameOf, prefetch, urlOf, useData } from './store';
import { entries, Nothing, Pager, SearchBox, useSearch } from './table';
import { accountPath, Card, Face, Tabs, useDesk } from './ui';

export function Line({ line }: { line: LogLine }) {
  const more = line.what === 'announce' ? line.more : termsOf(line);
  const { target } = line;
  return <span className="person"><Face username={line.who} /><span className="who"><span><strong dir="auto">{nameOf(line.who)}</strong> {didText(line)}{target && <> {isGone(target) ? <strong>{target}</strong> : <a href={`#account/${target}`} onPointerEnter={() => prefetch(accountPath(target))}><strong dir="auto">{nameOf(target)}</strong></a>}</>}</span>{more && <small dir="auto">{more}</small>}</span></span>;
}
const dayName = (ts: number) => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : new Date(ts).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
const FIELDS: Field<LogLine>[] = [
  { id: 'ts', label: 'When', kind: 'time', value: (l) => l.ts }, { id: 'who', label: 'Who', value: (l) => nameOf(l.who) }, { id: 'what', label: 'What', value: didText }, { id: 'target', label: 'Account', value: (l) => l.target },
  { id: 'more', label: 'Details', value: (l) => (l.what === 'announce' ? l.more : termsOf(l)) },
];
export function Activity() {
  const { data } = useDesk();
  const { logDays } = data.server!;
  const [kind, setKind] = useState<Kind>('all');
  const [who, setWho] = useState('');
  const [page, setPage] = useState(0);
  const { word, setWord, q, setNow } = useSearch(() => setPage(0));
  const query = { kind: kind === 'all' ? null : kind, who, q };
  const at = (n: number) => urlOf('admin-activity', { ...query, page: n });
  const { got, old } = useData<Page<LogLine>>(at(page));
  const days = new Map<string, LogLine[]>();
  for (const l of got?.rows ?? []) { const day = dayName(l.ts); if (days.has(day)) days.get(day)!.push(l); else days.set(day, [l]); }
  const clear = () => { setKind('all'); setWho(''); setNow(''); setPage(0); };
  return (
    <>
      <div className="bar"><SearchBox word={word} setWord={setWord} hint="Search the activity log" />
        <Tabs id="kind" label="Kind" value={kind} onChange={(k) => { setKind(k); setPage(0); }} options={Object.entries(KINDS) as [Kind, string][]} />
        <select id="who" aria-label="Done by" value={who} onChange={(e) => { setWho(e.target.value); setPage(0); }}><option value="">Done by anyone</option>{got?.people?.map((p) => <option key={p} value={p}>{nameOf(p)}</option>)}</select>
        <span className="total" role="status">{got && entries(got.total)}</span>
        <span className="bar-end"><SaveButton what="activity" name="activity" title="Activity log" about={[KINDS[kind], who && `by ${nameOf(who)}`, q && `search: ${q}`].filter(Boolean).join(', ')} fields={FIELDS} path="admin-activity" query={query} first={got} /></span></div>
      <Card className={`flush${old ? ' old' : ''}`}>
        {[...days].map(([day, lines]) => lines.length > 0 && <section key={day} className="day"><h3>{day}</h3><ul className="rows log">{lines.map((l) => <li key={l.id}><Line line={l} /><time className="soft" dateTime={new Date(l.ts).toISOString()}>{clockText(l.ts)}</time></li>)}</ul></section>)}
        <Nothing got={got} icon="activity" asked={!!q || !!who || kind !== 'all'} clear={clear}>Everything done on this page is listed here, with who did it and when.</Nothing>
        {got && <Pager got={got} page={page} setPage={setPage} near={(n) => prefetch(at(n))} newest />}
      </Card>
      <p className="soft foot">The log keeps {logDays} days. Nobody can edit it here.</p>
    </>
  );
}
