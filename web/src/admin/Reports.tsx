// Logon ki shikayatein doosre logon ke baare mein: khuli hui, aur 180 din tak woh bhi jo band ho chukin.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Notes } from './Account';
import { useDeeds } from './deeds';
import { agoText, canTouch, count, dateText, earlierText, endText, number, RANK, timeText } from './facts';
import type { DoneReport, Page, Report, Story } from './server';
import { nameOf, prefetch, urlOf, useData } from './store';
import { Facts, Split, Who } from './Split';
import { Nothing, Pager, SearchBox, useSearch } from './table';
import { accountPath, Button, Card, Empty, Held, Icon, Tabs, useDesk } from './ui';

export function Reports() {
  const { data, me } = useDesk();
  const { reports, waiting } = data;
  const [which, setWhich] = useState<'open' | 'done'>('open');
  const [page, setPage] = useState(0);
  const { word, setWord, q, setNow } = useSearch(() => setPage(0));
  const at = (n: number) => urlOf('admin-reports-done', { q, page: n });
  const { got, old } = useData<Page<DoneReport>>(at(page));
  const last = got ? Math.max(0, Math.ceil(got.total / got.size) - 1) : page;
  useEffect(() => { if (page > last) setPage(last); }, [page, last]);
  const some = (name: string, n: number | undefined) => <>{name}{!!n && <small> {number(n)}</small>}</>;
  const [all, setAll] = useState(0); // talash ke dauran bhi "Done" par poori ginti
  useEffect(() => { if (got && !q && !old) setAll(got.total); }, [got, q, old]);
  return (
    <>
      <div className="bar"><Tabs<'open' | 'done'> id="report-state" label="Which ones" value={which} onChange={setWhich} options={[['open', some('Open', waiting)], ['done', some('Done', all)]]} />
        {which === 'done' && <><SearchBox id="report-find" word={word} setWord={setWord} hint="Search words or account" />{q && <span className="total" role="status">{got && !old && count(got.total, 'report')}</span>}</>}</div>
      {which === 'open' ? reports.length > 0 ? <Split id="reports" label="Open reports" rows={reports}
        entry={(r) => ({ face: r.username, title: nameOf(r.username), ts: r.ts, text: r.reason, tone: r.taken ? 'good' : 'warn', say: !r.taken ? (r.how === 'again' ? 'Open again' : 'New') : r.taken === me ? 'You are on it' : `${nameOf(r.taken)} is on it` })}
        foot={waiting > reports.length && <p className="soft">The newest {number(reports.length)} of {number(waiting)} are shown. Close some to see the others.</p>}>
        {(r) => <One report={r} />}
      </Split> : <Card><Empty icon="reports" title="There are no open reports">When someone reports a person in the app, it appears here.</Empty></Card>
        : got && got.rows.length > 0 ? <Split id="reports-done" label="Closed reports" rows={got.rows} old={old}
          entry={(r) => ({ face: r.username, title: nameOf(r.username), ts: r.done!, text: r.reason, tone: r.how === 'suspended' ? 'bad' : '', say: endText(r) })}
          foot={got.total > got.size && <Pager got={got} page={page} setPage={setPage} near={(n) => prefetch(at(n))} newest small />}>
          {(r) => <Closed report={r} />}
        </Split> : <Card><Nothing got={got} icon="check" asked={!!q} clear={() => { setNow(''); setPage(0); }}>Reports you dismiss, or answer with a suspension, are kept here for 180 days.</Nothing></Card>}
      {which === 'done' && <p className="soft foot">Closed reports delete themselves after 180 days, or together with the account they are about.</p>}
    </>
  );
}
const By = ({ who }: { who: string }) => <a href={`#account/${who}`} dir="auto">{nameOf(who)}</a>;
const Top = ({ report: { username, reason } }: { report: DoneReport }) => <><Who username={username} name={nameOf(username)} note={`@${username}`}><a className="button" href={`#account/${username}`}>Open account<Icon name="right" /></a></Who><blockquote className="quote" dir="auto">{reason}</blockquote></>;

function One({ report: r }: { report: Report }) {
  const { data, me } = useDesk();
  const deeds = useDeeds();
  const { got } = useData<Story>(accountPath(r.username));
  const [closing, setClosing] = useState(false);
  const may = canTouch(data.role, me, r);
  const others = got?.reports.filter((x) => x.id !== r.id && !x.done) ?? [];
  const before = got?.reports.filter((x) => x.done) ?? [];
  return (
    <>
      <div className="split-body" data-report={r.id}>
        <Top report={r} />
        <Facts list={[['Reported by', <By key="by" who={r.reporter} />], ['When', timeText(r.ts)], ['Account since', got ? (got.account.joined ? dateText(got.account.joined) : 'Not recorded') : '…'], ['Earlier reports', got ? earlierText(before) : '…'], ['State', !r.taken ? (r.how === 'again' ? 'Open again' : 'New') : r.taken === me ? 'You are on it' : <span key="on" dir="auto">{nameOf(r.taken)} is on it</span>]]} />
        {r.suspended && <Held until={r.until} why={got?.account.why ?? null} />}
        {others.length > 0 && <><h3>Other open reports about this account</h3><ul className="rows">{others.map((x) => <li key={x.id}><span className="who"><span dir="auto">{x.reason}</span><small>By {nameOf(x.reporter)}</small></span><span className="soft">{agoText(x.ts)}</span></li>)}</ul></>}
        {before.length > 0 && <><h3>Earlier reports about this account</h3><Past list={before} /></>}
        {got && r.username !== me && (may || data.role === 'owner') && <><h3>Team notes</h3><Notes username={r.username} list={got.notes} /></>}
      </div>
      {closing ? <Dismiss id={r.id} close={() => setClosing(false)} /> : <div className="acts">{r.taken === me ? <Button icon="close" data-take onClick={() => void deeds.take(r.id, false)}>Leave it</Button> : <Button kind={r.taken ? '' : 'main'} icon="eye" data-take onClick={() => void deeds.take(r.id, true)}>{r.taken ? 'Take over' : 'I am on it'}</Button>}
        <Button icon="check" data-dismiss onClick={() => setClosing(true)}>Dismiss</Button>
        {may && !r.suspended && <Button icon="stop" onClick={() => void deeds.suspend([r.username], others.length + 1)}>Suspend</Button>}
        {may && RANK[data.role] >= RANK.admin && <Button icon="bin" kind="danger" className="far" onClick={() => void deeds.remove(r.username)}>Delete account</Button>}</div>}
    </>
  );
}
/** Wajah zaroori nahi, magar baad mein "yeh kyun band hui thi" ka jawab yehi hai. */
function Dismiss({ id, close }: { id: number; close(): void }) {
  const deeds = useDeeds();
  const [why, setWhy] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { field.current!.focus(); }, []);
  return (
    <form className="split-form" onSubmit={(e: FormEvent) => { e.preventDefault(); void deeds.dismiss(id, why.trim()); }}>
      <label htmlFor={`why-${id}`}>Why? <small className="soft">Optional, only the team sees it</small></label>
      <textarea ref={field} id={`why-${id}`} rows={2} maxLength={200} dir="auto" value={why} placeholder="For example: they talked and it is settled" onChange={(e) => setWhy(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form!.requestSubmit(); }} />
      <div className="acts"><button className="button main" data-yes><Icon name="check" />Dismiss the report</button><Button kind="link" onClick={close}>Cancel</Button></div>
    </form>
  );
}
function Closed({ report: r }: { report: DoneReport }) {
  const { data, me } = useDesk();
  const deeds = useDeeds();
  const { got } = useData<Story>(accountPath(r.username));
  const before = got?.reports.filter((x) => x.done && x.id !== r.id) ?? [];
  const mayRead = r.username !== me && (data.role === 'owner' || (!!got && canTouch(data.role, me, got.account)));
  return (
    <>
      <div className="split-body" data-report={r.id}>
        <Top report={r} />
        <Facts list={[['Reported by', <By key="by" who={r.reporter} />], ['When', timeText(r.ts)], ['Closed by', <By key="who" who={r.done_by!} />], ['Closed', timeText(r.done!)], ['Result', endText(r)]]} />
        <h3>{r.how === 'suspended' ? 'Reason, also shown to the person' : 'Reason'}</h3>
        {r.why ? <p className="bug-reply" data-why dir="auto">{r.why}</p> : <p className="soft" data-why>No reason was written.</p>}
        {got?.account.suspended && <Held until={got.account.until} why={null} />}
        {before.length > 0 && <><h3>Other closed reports about this account</h3><Past list={before} /></>}
        {got && mayRead && <><h3>Team notes</h3><Notes username={r.username} list={got.notes} /></>}
      </div>
      <div className="acts"><Button icon="refresh" data-again onClick={() => void deeds.reportAgain(r.id)}>Open again</Button></div>
    </>
  );
}
/** Pehle ki reports: wajah, kis ne, kya hua. */
export const Past = ({ list }: { list: DoneReport[] }) => <ul className="rows" data-past>{[...list].sort((a, b) => b.done! - a.done!).map((x) => <li key={x.id}><span className="who"><span dir="auto">{x.reason}</span><small dir="auto">{endText(x)} by {nameOf(x.done_by!)}{x.why && `: ${x.why}`}</small></span><time className="soft" dateTime={new Date(x.done!).toISOString()} title={timeText(x.done!)}>{agoText(x.done!)}</time></li>)}</ul>;
