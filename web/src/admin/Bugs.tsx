// App ki kharabiyan jo log "Report a problem" se bhejte hain. Logon ki shikayatein alag safhe (Reports) par hain.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BUG_PLACES, factList } from '../lib/bugs';
import type { BugPlace } from '../types';
import { useDeeds } from './deeds';
import { agoText, count, timeText } from './facts';
import { api, type BugLine, type Page } from './server';
import { nameOf, prefetch, urlOf, useData } from './store';
import { Nothing, Pager, SearchBox, useSearch } from './table';
import { Button, Card, Icon, Person, Tabs, useDesk, type IconName } from './ui';

type State = 'open' | 'new' | 'doing' | 'done';
const STATES: Record<BugLine['state'], [string, string, IconName]> = { new: ['New', 'note', 'mail'], doing: ['Being fixed', 'note', 'eye'], fixed: ['Fixed', 'good', 'check'], closed: ['Closed', 'note', 'close'] };

export function Bugs() {
  const { data } = useDesk();
  const { fresh, doing } = data.bugs ?? { fresh: 0, doing: 0 };
  const [state, setState] = useState<State>('open');
  const [place, setPlace] = useState<'' | BugPlace>('');
  const [page, setPage] = useState(0);
  const { word, setWord, q, setNow } = useSearch(() => setPage(0));
  const at = (n: number) => urlOf('admin-bugs', { state: state === 'open' ? null : state, place, q, page: n });
  const { got, old } = useData<Page<BugLine>>(at(page));
  const last = got ? Math.max(0, Math.ceil(got.total / got.size) - 1) : page;
  useEffect(() => { if (page > last) setPage(last); }, [page, last]); // is safhe ki aakhri bhi band ho gayi
  const some = (n: number) => (n ? ` (${n})` : '');
  return (
    <>
      <div className="bar"><Tabs id="bug-state" label="Which ones" value={state} onChange={(s) => { setState(s); setPage(0); }} options={[['open', `Open${some(fresh + doing)}`], ['new', `New${some(fresh)}`], ['doing', `Being fixed${some(doing)}`], ['done', 'Done']]} /></div>
      <div className="bug-find"><SearchBox word={word} setWord={setWord} hint="Search words or account" /><select id="bug-place" aria-label="Part of the app" value={place} onChange={(e) => { setPlace(e.target.value as typeof place); setPage(0); }}><option value="">Every part of the app</option>{Object.entries(BUG_PLACES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        <span className="soft" role="status">{got && count(got.total, 'report')}</span></div>
      {got && got.rows.length > 0 && <div id="bugs" className={`reports${old ? ' old' : ''}`}>{got.rows.map((b) => <One key={b.id} bug={b} />)}</div>}
      {(!got || !got.rows.length) && <Card><Nothing got={got} icon="bug" asked={!!q || !!place || state !== 'open'} clear={() => { setState('open'); setPlace(''); setNow(''); setPage(0); }}>When someone reports a problem with the app, it appears here.</Nothing></Card>}
      {got && <Pager got={got} page={page} setPage={setPage} near={(n) => prefetch(at(n))} newest />}
      <p className="soft foot">Only the owner and admins see this page. Finished reports delete themselves after 90 days, with their pictures.</p>
    </>
  );
}

function One({ bug }: { bug: BugLine }) {
  const { me } = useDesk();
  const deeds = useDeeds();
  const [writing, setWriting] = useState(false);
  const [word, tone, icon] = STATES[bug.state];
  const done = bug.state === 'fixed' || bug.state === 'closed';
  const facts = factList(bug.device);
  return (
    <Card className="bug">
      <div className="report-head" data-bug={bug.id}><Person username={bug.username} open /><span className={`level ${tone}`}><Icon name={icon} />{word}</span><span className="tag">{BUG_PLACES[bug.place] ?? BUG_PLACES.other}</span><time className="soft" dateTime={new Date(bug.ts).toISOString()} title={timeText(bug.ts)}>{agoText(bug.ts)}</time></div>
      <blockquote dir="auto">{bug.text}</blockquote>
      {facts.length > 0 && <dl className="bug-facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
      {bug.picture && <Picture id={bug.id} by={nameOf(bug.username)} />}
      {bug.taken && !done && <p className="taken"><Icon name="eye" /><span>{bug.taken === me ? 'You are' : <><b dir="auto">{nameOf(bug.taken)}</b> is</>} on this</span></p>}
      {bug.reply && !writing && <div className="bug-reply"><small>Answer to {nameOf(bug.username)}, {bug.seen ? 'seen' : 'not seen yet'}</small><p dir="auto">{bug.reply}</p></div>}
      {writing ? <Answer bug={bug} close={() => setWriting(false)} /> : <div className="acts">
        {done ? <Button icon="refresh" onClick={() => void deeds.bugAnswer(bug.id, 'doing')}>Open again</Button>
          : bug.taken === me ? <Button icon="close" data-take onClick={() => void deeds.bugTake(bug.id, false)}>Leave it</Button> : <Button icon="eye" data-take onClick={() => void deeds.bugTake(bug.id, true)}>{bug.taken ? 'Take over' : 'I am on it'}</Button>}
        <Button icon="note" data-answer onClick={() => setWriting(true)}>{done || bug.reply ? 'Change the answer' : 'Answer or finish'}</Button></div>}
    </Card>
  );
}
function Answer({ bug, close }: { bug: BugLine; close(): void }) {
  const deeds = useDeeds();
  const [text, setText] = useState(bug.reply ?? '');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current!.focus(); }, []);
  const said = text.trim();
  const done = bug.state === 'fixed' || bug.state === 'closed';
  const go = async (state: 'fixed' | 'closed' | null) => { if (await deeds.bugAnswer(bug.id, state, said)) close(); };
  return (
    <form className="bug-answer" onSubmit={(e: FormEvent) => { e.preventDefault(); if (said) void go(null); }}>
      <label htmlFor={`answer-${bug.id}`}>Answer</label>
      <textarea ref={field} id={`answer-${bug.id}`} rows={3} maxLength={1000} dir="auto" value={text} placeholder={`${nameOf(bug.username)} sees this under My reports`} onChange={(e) => setText(e.target.value)} />
      <div className="acts">{!done && <Button kind="main" icon="check" data-fixed onClick={() => void go('fixed')}>Mark as fixed</Button>}
        <button className="button" data-reply disabled={!said || said === bug.reply}><Icon name="mail" />{done ? 'Save the answer' : 'Only send the answer'}</button>
        {!done && <Button icon="stop" data-close disabled={!said} title={said ? undefined : 'Write the reason first'} onClick={() => void go('closed')}>Close without a fix</Button>}
        <Button kind="link" onClick={close}>Cancel</Button></div>
    </form>
  );
}
function Picture({ id, by }: { id: number; by: string }) {
  const { trouble } = useDesk();
  const [url, setUrl] = useState('');
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const show = async () => {
    try {
      const { type, data } = await api<{ type: string; data: string }>(`admin-bug-picture?id=${id}`);
      setUrl(URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })));
    } catch (e) { trouble(e); }
  };
  return <div className="bug-picture">{url ? <a href={url} target="_blank" rel="noopener" title="Open in full size"><img src={url} alt={`Screenshot from ${by}`} /></a> : <Button icon="screen" data-picture onClick={() => void show()}>Show the screenshot</Button>}</div>;
}
