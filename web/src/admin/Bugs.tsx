// App ki kharabiyan jo log "Report a problem" se bhejte hain. Logon ki shikayatein alag safhe (Reports) par hain.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BUG_PLACES, factList } from '../lib/bugs';
import type { BugPlace } from '../types';
import { useDeeds } from './deeds';
import { agoText, count, number, timeText } from './facts';
import { api, type BugGroup, type BugLine, type Page } from './server';
import { nameOf, prefetch, urlOf, useData } from './store';
import { Facts, Split, Who } from './Split';
import { Nothing, Pager, SearchBox, useSearch } from './table';
import { Button, Card, Icon, Person, Tabs, useDesk, type DotTone } from './ui';

type Which = 'open' | 'new' | 'doing' | 'done';
const STATES: Record<BugLine['state'], [string, DotTone]> = { new: ['New', 'warn'], doing: ['Being fixed', 'good'], fixed: ['Fixed', 'good'], closed: ['Closed', ''] };
const placeOf = (b: BugLine) => BUG_PLACES[b.place] ?? BUG_PLACES.other;

export function Bugs() {
  const { data } = useDesk();
  const { fresh, doing } = data.bugs ?? { fresh: 0, doing: 0 };
  const [state, setState] = useState<Which>('open');
  const [place, setPlace] = useState<'' | BugPlace>('');
  const [page, setPage] = useState(0);
  const { word, setWord, q, setNow } = useSearch(() => setPage(0));
  const at = (n: number) => urlOf('admin-bugs', { state: state === 'open' ? null : state, place, q, page: n });
  const { got, old } = useData<Page<BugGroup>>(at(page));
  const last = got ? Math.max(0, Math.ceil(got.total / got.size) - 1) : page;
  useEffect(() => { if (page > last) setPage(last); }, [page, last]); // is safhe ki aakhri bhi band ho gayi
  const some = (name: string, n: number) => <>{name}{n > 0 && <small> {number(n)}</small>}</>;
  return (
    <>
      <div className="bar"><SearchBox word={word} setWord={setWord} hint="Search words or account" />
        <Tabs<Which> id="bug-state" label="Which ones" value={state} onChange={(s) => { setState(s); setPage(0); }} options={[['open', some('Open', fresh + doing)], ['new', some('New', fresh)], ['doing', some('Being fixed', doing)], ['done', 'Done']]} />
        <select id="bug-place" aria-label="Part of the app" value={place} onChange={(e) => { setPlace(e.target.value as typeof place); setPage(0); }}><option value="">Every part of the app</option>{Object.entries(BUG_PLACES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
        <span className="total" role="status">{got && count(got.total, 'report')}</span></div>
      {got && got.rows.length > 0 ? <Split id="bugs" label="Reported problems" rows={got.rows} old={old}
        entry={(b) => ({ face: b.username, title: nameOf(b.username), ts: b.ts, text: b.text, tone: STATES[b.state][1], say: [STATES[b.state][0], placeOf(b), b.more.length > 0 && count(b.more.length + 1, 'report')].filter(Boolean).join(', ') })}
        foot={got.total > got.size && <Pager got={got} page={page} setPage={setPage} near={(n) => prefetch(at(n))} newest small />}>
        {(b) => <One bug={b} />}
      </Split> : <Card><Nothing got={got} icon="bug" asked={!!q || !!place || state !== 'open'} clear={() => { setState('open'); setPlace(''); setNow(''); setPage(0); }}>When someone reports a problem with the app, it appears here.</Nothing></Card>}
      <p className="soft foot">Only the owner and admins see this page. Finished reports delete themselves after 90 days, with their pictures.</p>
    </>
  );
}

function One({ bug }: { bug: BugGroup }) {
  const { me } = useDesk();
  const deeds = useDeeds();
  const [doing, setDoing] = useState<'' | 'answer' | 'same'>('');
  const done = bug.state === 'fixed' || bug.state === 'closed';
  const close = () => setDoing('');
  return (
    <>
      <div className="split-body" data-bug={bug.id}>
        <Who username={bug.username} name={nameOf(bug.username)} note={`@${bug.username}`}><a className="button" href={`#account/${bug.username}`}>Open account<Icon name="right" /></a></Who>
        <blockquote className="quote" dir="auto">{bug.text}</blockquote>
        <Facts list={[['When', timeText(bug.ts)], ['Part of the app', placeOf(bug)], ['State', bug.taken && !done ? <span key="s" dir="auto">{bug.taken === me ? 'You are on it' : `${nameOf(bug.taken)} is on it`}</span> : STATES[bug.state][0]], ...factList(bug.device)]} />
        {bug.picture && <Picture id={bug.id} by={nameOf(bug.username)} />}
        {bug.reply && doing !== 'answer' && <><h3>{bug.more.length ? `Answer to all ${bug.more.length + 1} reports` : `Your answer, ${bug.seen ? 'seen' : 'not seen yet'}`}</h3><p className="bug-reply" dir="auto">{bug.reply}</p></>}
        {bug.more.length > 0 && <><h3>{count(bug.more.length, 'more report')} of the same problem</h3><ul className="bug-more">{bug.more.map((b) => <li key={b.id} data-same={b.id}>
          <div className="bug-who"><Person username={b.username} open /><time className="soft" dateTime={new Date(b.ts).toISOString()} title={timeText(b.ts)}>{agoText(b.ts)}</time><Button kind="link" onClick={() => void deeds.bugJoin(b.id, null)}>Not the same</Button></div>
          <blockquote dir="auto">{b.text}</blockquote><p className="soft">{factList(b.device).map(([name, value]) => `${name}: ${value}`).join(', ')}</p>{b.picture && <Picture id={b.id} by={nameOf(b.username)} />}</li>)}</ul></>}
      </div>
      {doing === 'answer' ? <Answer bug={bug} close={close} /> : doing === 'same' ? <Same bug={bug} close={close} /> : <div className="acts">
        {done ? <Button icon="refresh" onClick={() => void deeds.bugAnswer(bug.id, 'doing')}>Open again</Button>
          : bug.taken === me ? <Button icon="close" data-take onClick={() => void deeds.bugTake(bug.id, false)}>Leave it</Button> : <Button kind={bug.taken ? '' : 'main'} icon="eye" data-take onClick={() => void deeds.bugTake(bug.id, true)}>{bug.taken ? 'Take over' : 'I am on it'}</Button>}
        <Button icon="note" data-answer onClick={() => setDoing('answer')}>{done || bug.reply ? 'Change the answer' : 'Answer or finish'}</Button>
        <Button icon="copy" data-join onClick={() => setDoing('same')}>Same as another</Button></div>}
    </>
  );
}
/** Yehi masla kis report mein pehle se hai? Jin ki ghalti ya jagah aik ho woh upar. */
function Same({ bug, close }: { bug: BugGroup; close(): void }) {
  const deeds = useDeeds();
  const { word, setWord, q } = useSearch(() => {});
  const { got } = useData<Page<BugGroup>>(urlOf('admin-bugs', { state: 'all', q }));
  const alike = (b: BugLine) => (bug.device?.error && b.device?.error === bug.device.error ? 2 : 0) + (b.place === bug.place ? 1 : 0);
  const list = (got?.rows ?? []).filter((b) => b.id !== bug.id).sort((a, b) => alike(b) - alike(a)).slice(0, 8);
  return (
    <div className="split-form bug-same">
      <strong>Which report is about the same problem?</strong>
      <p className="soft">They become one entry. One answer goes to everyone in it.</p>
      <SearchBox id={`same-${bug.id}`} word={word} setWord={setWord} hint="Search words or account" />
      {got && !list.length && <p className="soft">No other reports found.</p>}
      <ul>{list.map((b) => <li key={b.id}><button type="button" data-to={b.id} onClick={() => void deeds.bugJoin(bug.id, b.id).then(close)}><span dir="auto">{b.text}</span><small>{[nameOf(b.username), placeOf(b), STATES[b.state][0], alike(b) > 1 && 'same error', b.more.length > 0 && count(b.more.length + 1, 'report')].filter(Boolean).join(', ')}</small></button></li>)}</ul>
      <Button kind="link" onClick={close}>Cancel</Button>
    </div>
  );
}

function Answer({ bug, close }: { bug: BugGroup; close(): void }) {
  const deeds = useDeeds();
  const [text, setText] = useState(bug.reply ?? '');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current!.focus(); }, []);
  const said = text.trim();
  const done = bug.state === 'fixed' || bug.state === 'closed';
  const go = async (state: 'fixed' | 'closed' | null) => { if (await deeds.bugAnswer(bug.id, state, said)) close(); };
  return (
    <form className="split-form" onSubmit={(e: FormEvent) => { e.preventDefault(); if (said) void go(null); }}>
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
