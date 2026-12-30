// Aik account ka poora safha: #account/<username>.
import { useState } from 'react';
import { deviceName } from '../lib/format';
import { ipText, placeText, whatOf, type Watched } from '../lib/watch';
import type { Role } from '../types';
import { Line } from './Activity';
import { Frame, Graph, Legend } from './Chart';
import { useDeeds } from './deeds';
import { ACTIVE, agoText, canTouch, count, dateText, endText, number, partText, RANK, ROLES, sizeText, slotsFor, spanText, sumIn, timeText } from './facts';
import { Email, SecurityTable } from './Logs';
import type { GraphBlock, Paper } from './paper';
import { Past } from './Reports';
import { every, SaveDialog } from './Save';
import { api, type LogLine, type Page, type Story } from './server';
import { nameOf, urlOf, useData } from './store';
import { Nothing, Pager, Waiting } from './table';
import { accountPath, Button, Card, Empty, Face, Held, Here, Icon, Meter, RoleTag, Status, Tabs, useDesk } from './ui';

type Part = 'about' | 'logins' | 'reports' | 'history';

export function AccountPage() {
  const { data, me, by } = useDesk();
  const deeds = useDeeds();
  const [username] = useState(() => decodeURIComponent(location.hash.split(/[/?]/)[1] ?? '')); // naya pata naya safha hai
  const { got, lost } = useData<Story>(accountPath(username));
  const [part, setPart] = useState<Part>('about');
  const [saving, setSaving] = useState(false);
  const back = <a className="back" href="#accounts"><Icon name="left" />All accounts</a>;
  if (lost) return <>{back}<Card><Empty icon="accounts" title="This account does not exist">It may have been deleted. The <a href={`#activity`}>activity log</a> says by whom.</Empty></Card></>;
  if (!got) return <>{back}<Card><Waiting /></Card></>;
  const { account: a, reports, notes, files, logins } = got;
  const may = canTouch(data.role, me, a);
  const [open, past] = [reports.filter((r) => !r.done), reports.filter((r) => r.done)];
  const mayNote = username !== me && (may || data.role === 'owner');
  const slots = slotsFor('month', data.today);
  const graph: GraphBlock | null = logins && { kind: 'graph', title: 'Logins', note: 'By day, last 30 days', bars: true, slots, unit: 'number', open: true,
    series: [{ name: 'Logins', values: sumIn(slots, logins.days.map((d) => ({ day: d.day, n: d.good }))), look: 'main' }, { name: 'Wrong passwords', values: sumIn(slots, logins.days.map((d) => ({ day: d.day, n: d.bad }))), look: 'bad' }] };
  const facts: [string, React.ReactNode][] = [
    ['Created', a.joined ? `${dateText(a.joined)} (${spanText(Date.now() - a.joined)} ago)` : 'Not recorded'], ['Last active', a.activity ? ACTIVE[a.activity] : 'Not known'],
    ...(a.mail === undefined ? [] : [['Email', typeof a.mail === 'string' ? <Email key="e" username={username} hint={a.mail} /> : a.mail ? 'Added' : 'Not added'] as [string, React.ReactNode]]),
    ['Files sent', count(files.n, 'file')], ['Largest file', files.n ? sizeText(files.biggest) : 'None'], ['Reports', reports.length ? [open.length && `${number(open.length)} open`, past.length && `${number(past.length)} closed`].filter(Boolean).join(', ') : 'None'],
  ];
  const paper = (security: Watched[], history: LogLine[]): Paper => ({ title: a.name, lines: [`@${username}, ${a.role ? ROLES[a.role] : 'Member'}`, by()], blocks: [
    { kind: 'tiles', tiles: [{ name: 'Status', value: a.suspended ? 'Suspended' : 'Active', note: a.until ? `Until ${timeText(a.until)}` : a.why ?? '' }, { name: 'Created', value: a.joined ? dateText(a.joined) : 'Not recorded', note: '' }, { name: 'Last active', value: a.activity ? ACTIVE[a.activity] : 'Not known', note: '' }, { name: 'Files', value: sizeText(a.bytes), note: count(files.n, 'file') }] },
    ...(graph ? [graph] : []), ...(security.length ? [{ kind: 'table' as const, title: 'Logins and security', note: 'Last 30 days, newest first', columns: [{ label: 'When', kind: 'time' as const }, { label: 'What' }, { label: 'Address' }, { label: 'Browser' }], rows: security.map((r) => [r.ts, whatOf(r)[0], [ipText(r.ip!), placeText(r.place)].filter(Boolean).join(', '), deviceName(r.device)]) }] : []),
    ...(reports.length ? [{ kind: 'table' as const, title: 'Reports', columns: [{ label: 'When', kind: 'time' as const }, { label: 'By' }, { label: 'Reason' }, { label: 'Result' }], rows: reports.map((r) => [r.ts, r.reporter, r.reason, r.done ? [`${endText(r)} by ${nameOf(r.done_by!)}`, r.why].filter(Boolean).join(': ') : 'Open']) }] : []),
    ...(history.length ? [{ kind: 'table' as const, title: 'What the team did', columns: [{ label: 'When', kind: 'time' as const }, { label: 'Who' }, { label: 'What' }], rows: history.map((l) => [l.ts, nameOf(l.who), l.what]) }] : []),
  ] });
  const tabs: [Part, React.ReactNode][] = [['about', 'About'], ...(logins ? [['logins', 'Logins'] as [Part, string]] : []), ['reports', <>Reports and notes{reports.length + notes.length > 0 && <small> {number(reports.length + notes.length)}</small>}</>], ...(data.server ? [['history', 'History'] as [Part, string]] : [])];
  return (
    <>
      {back}
      <section className="profile">
        <Face username={username} big />
        <div><h2 id="account-name" dir="auto">{a.name}</h2><p className="profile-tags"><span className="soft">@{username}</span><Status suspended={a.suspended} until={a.until} />{a.role && <RoleTag role={a.role} />}{data.here.includes(username) && username !== me && <Here />}</p></div>
        <div className="acts">
          {may ? <>
            <Button icon="exit" id="one-logout" onClick={() => void deeds.logOut([username])}>Log out everywhere</Button>
            {a.suspended ? <><Button icon="check" id="one-allow" onClick={() => void deeds.allow([username])}>Allow again</Button><Button icon="activity" id="one-longer" onClick={() => void deeds.suspend([username])}>Change time or reason</Button></> : <Button icon="stop" id="one-suspend" onClick={() => void deeds.suspend([username])}>Suspend</Button>}
            {RANK[data.role] >= RANK.admin && <Button icon="bin" id="one-delete" kind="danger" onClick={() => void deeds.remove(username)}>Delete</Button>}</>
            : <p className="soft">{username === me ? 'This is your own account.' : 'You cannot change this account: its role is the same as yours or higher.'}</p>}
          {data.server && <Button id="account-export" icon="save" onClick={() => setSaving(true)}>Export</Button>}
        </div>
        {a.suspended && <Held until={a.until} why={a.why} />}
      </section>
      <div className="bar"><Tabs id="part" label="Part" value={part} onChange={setPart} options={tabs} /></div>
      {part === 'about' && <div className="two uneven">
        <div className="stack">
          {graph && <section className="card flush"><Frame id="account-logins" block={graph} side={<Legend items={graph.series.map((s) => [s.look, s.name])} />}><Graph block={graph} /></Frame></section>}
          {logins && <div className="two">
            <Card title="Browsers" note="Newest first">{logins.devices.length ? <ul className="rows">{devicesOf(logins.devices).map((d) => <li key={d.name}><span className="place"><Icon name={/Android|iOS|app/.test(d.name) ? 'phone' : 'screen'} />{d.name}</span><span className="soft">{agoText(d.last)}</span></li>)}</ul> : <p className="soft">No logins in the last 30 days.</p>}</Card>
            <Card title="Addresses" note="Newest first">{logins.addresses.length ? <ul className="rows">{logins.addresses.map((x) => <li key={x.ip}><span className="who"><a className="mono" href={`#security?ip=${encodeURIComponent(x.ip)}`}>{ipText(x.ip)}</a><small>{[placeText(x.place), count(x.n, 'login')].filter(Boolean).join(', ')}</small></span><span className="soft">{agoText(x.last)}</span></li>)}</ul> : <p className="soft">No logins in the last 30 days.</p>}</Card></div>}
        </div>
        <div className="stack">
          <Card title="Account"><dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card>
          <Card title="Space" note={`Each person may use ${sizeText(data.mostEach)} for files`}><div className="space"><span>Files</span><b>{sizeText(a.bytes)} <small>{partText(a.bytes, data.mostEach)}</small></b><Meter part={a.bytes / data.mostEach} label="Files" /></div></Card>
          {data.role === 'owner' && a.role !== 'owner' && <Card title="Role"><Tabs id="role" label="Role" value={a.role ?? 'member'} onChange={(v: Role | 'member') => { if (v !== (a.role ?? 'member')) void deeds.setRole(username, v === 'member' ? null : v); }} options={[['member', 'Member'], ['moderator', ROLES.moderator], ['admin', ROLES.admin]]} />
            {a.suspended && <p className="soft foot">Allow this account again before giving it a role.</p>}</Card>}
        </div>
      </div>}
      {part === 'logins' && <SecurityTable who={username} />}
      {part === 'reports' && <div className="two">
        <div><Card title="Open reports">{open.length ? <ul className="rows">{open.map((r) => <li key={r.id}><span className="who"><span dir="auto">{r.reason}</span><small>By {nameOf(r.reporter)}, {agoText(r.ts)}</small></span><a href={`#reports?id=${r.id}`}>Review</a></li>)}</ul> : <Empty icon="reports" title="No open reports" />}</Card>
          {past.length > 0 && <Card title="Closed reports" note="Kept for 180 days"><Past list={past} /></Card>}</div>
        <Card title="Team notes">{mayNote ? <Notes username={username} list={notes} /> : <p className="soft">{username === me ? 'Notes about you are not shown to you.' : 'Only people with a higher role can read these notes.'}</p>}</Card></div>}
      {part === 'history' && <History username={username} />}
      {saving && <SaveDialog what="account" name={username} title={a.name} formats={['pdf', 'xlsx']} rows={0} preview={paper([], [])} close={() => setSaving(false)} whole={async (_, said) => {
        const [security, history] = [await every<Watched>('admin-security', { who: username }, 2000, said), await every<LogLine>('admin-activity', { target: username }, 2000, said)];
        return { paper: paper(security, history), rows: security.length + history.length };
      }} />}
    </>
  );
}
function devicesOf(list: { device: string | null; last: number }[]) {
  const out = new Map<string, number>();
  for (const d of list) out.set(deviceName(d.device), Math.max(out.get(deviceName(d.device)) ?? 0, d.last));
  return [...out].map(([name, last]) => ({ name, last })).slice(0, 8);
}
function History({ username }: { username: string }) {
  const { logDays } = useDesk().data.server!;
  const [page, setPage] = useState(0);
  const { got, old } = useData<Page<LogLine>>(urlOf('admin-activity', { target: username, page, size: 25 }));
  return <Card title="What the team did" note={`With this account, last ${logDays} days`} className={old ? 'old' : ''}>
    {got && got.rows.length > 0 && <ul id="history" className="rows log">{got.rows.map((l) => <li key={l.id}><Line line={l} /><time className="soft" dateTime={new Date(l.ts).toISOString()}>{timeText(l.ts)}</time></li>)}</ul>}
    <Nothing got={got} icon="activity" asked={false}>Nobody has done anything with this account.</Nothing>{got && <Pager got={got} page={page} setPage={setPage} newest />}</Card>;
}
/** Portal walon ki aapas ki yaad-dehani. */
export function Notes({ username, list }: { username: string; list: Story['notes'] }) {
  const { data, me, run } = useDesk();
  const [text, setText] = useState('');
  const words = text.trim();
  return (
    <section id="notes">
      <form onSubmit={(e) => { e.preventDefault(); if (words) void run(async () => { await api('staff-note', { username, text: words }); setText(''); return 'The note is saved.'; }); }}>
        <textarea id="note-text" rows={2} maxLength={500} dir="auto" aria-label={`Note about ${username}`} placeholder="Something the team should know" value={text} onChange={(e) => setText(e.target.value)} />
        {words ? <button className="button main" id="note-save">Save note</button> : <p className="soft">Only the team sees notes. {username} does not.</p>}
      </form>
      {list.length > 0 && <ul className="notes">{list.map((n) => <li key={n.id} data-note={n.id}><p dir="auto">{n.text}</p><small>{nameOf(n.who)}, {agoText(n.ts)}</small>
        {(n.who === me || RANK[data.role] >= RANK.admin) && <Button kind="icon" icon="bin" aria-label="Delete this note" title="Delete this note" onClick={() => void run(async () => { await api('staff-note-delete', { id: n.id }); return 'The note is deleted.'; })} />}</li>)}</ul>}
    </section>
  );
}
