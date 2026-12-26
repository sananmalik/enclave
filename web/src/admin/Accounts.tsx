import { useEffect, useRef, useState } from 'react';
import type { Role } from '../types';
import { useDeeds } from './deeds';
import { ACTIVE, agoText, canTouch, count, dateText, FILTERS, number, pickAccounts, RANK, ROLES, sizeText, type Filter, type Sort } from './facts';
import { Line } from './Activity';
import { Button, Card, Empty, Face, Icon, Person, RoleTag, Status, Tabs, useDesk } from './ui';

const PER_PAGE = 50;
const COLUMNS: [Sort, string, string?][] = [['name', 'Person'], ['role', 'Role'], ['joined', 'Created'], ['activity', 'Last active'], ['bytes', 'Files', 'number'], ['status', 'Status']];
export function Accounts() {
  const { data, me, open } = useDesk();
  const deeds = useDeeds();
  const [view, setView] = useState({ word: '', show: 'all' as Filter, sort: 'name' as Sort, down: false });
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const change = (to: Partial<typeof view>) => { setView({ ...view, ...to }); setPage(0); };
  const all = pickAccounts(data.accounts, view);
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  const at = Math.min(page, pages - 1);
  const shown = all.slice(at * PER_PAGE, (at + 1) * PER_PAGE);
  const mayPick = (u: string) => canTouch(data.role, me, data.accounts.find((a) => a.username === u)!);
  const free = shown.filter((a) => mayPick(a.username));
  const picked = all.filter((a) => chosen.has(a.username) && mayPick(a.username)); // chhupe hue par kabhi kaam na ho
  const users = picked.map((a) => a.username);
  const pick = (list: string[], on: boolean) => setChosen(new Set(on ? [...users, ...list] : users.filter((u) => !list.includes(u))));
  const then = async (work: Promise<boolean>) => { if (await work) setChosen(new Set()); };
  const every = free.length > 0 && free.every((a) => chosen.has(a.username));
  const now = Date.now();
  return (
    <>
      <div className="bar">
        <label className="search"><Icon name="search" /><input id="find" type="search" placeholder="Search name or username" aria-label="Search accounts" autoComplete="off" value={view.word} onChange={(e) => change({ word: e.target.value })} /></label>
        <Tabs id="show" label="Which accounts" value={view.show} onChange={(show) => change({ show })} options={(Object.keys(FILTERS) as Filter[]).map((id) => [id, <>{FILTERS[id][0]} <small>{number(data.accounts.filter((a) => FILTERS[id][1](a, now)).length)}</small></>])} />
      </div>
      <Card className="flush">
        <div className={`picked${users.length ? ' on' : ''}`} role="group" aria-label="Selected accounts">
          <span role="status">{users.length ? `${number(users.length)} selected` : count(all.length, 'account')}</span>
          {users.length > 0 && <>
            <Button id="do-logout" icon="exit" onClick={() => void then(deeds.logOut(users))}>Log out</Button>
            <Button id="do-suspend" icon="stop" disabled={!picked.some((a) => !a.suspended)} onClick={() => void then(deeds.suspend(picked.filter((a) => !a.suspended).map((a) => a.username)))}>Suspend</Button>
            <Button id="do-allow" icon="check" disabled={!picked.some((a) => a.suspended)} onClick={() => void then(deeds.allow(picked.filter((a) => a.suspended).map((a) => a.username)))}>Allow again</Button>
            <Button kind="link" onClick={() => setChosen(new Set())}>Clear</Button>
          </>}
        </div>
        <table id="accounts">
          <thead><tr>
            <th><input type="checkbox" id="pick-all" aria-label="Select every account on this page" disabled={!free.length} checked={every} ref={(e) => { if (e) e.indeterminate = !every && free.some((a) => chosen.has(a.username)); }} onChange={(e) => pick(free.map((a) => a.username), e.target.checked)} /></th>
            {COLUMNS.map(([id, label, kind]) => <th key={id} scope="col" className={kind} aria-sort={view.sort === id ? (view.down ? 'descending' : 'ascending') : undefined}>
              <button type="button" id={`by-${id}`} onClick={() => change({ sort: id, down: view.sort === id ? !view.down : id === 'joined' || id === 'bytes' })}>{label}{view.sort === id && <i aria-hidden="true">{view.down ? '↓' : '↑'}</i>}</button></th>)}
            <th><span className="hidden">Details</span></th>
          </tr></thead>
          <tbody>{shown.map((a) => (
            <tr key={a.username} data-account={a.username} className={chosen.has(a.username) ? 'on' : ''} onClick={(e) => { if (!(e.target as Element).closest('input, button') && !String(getSelection())) open(a.username); }}>
              <td><input type="checkbox" id={`pick-${a.username}`} aria-label={`Select ${a.username}`} disabled={!mayPick(a.username)} checked={users.includes(a.username)} onChange={(e) => pick([a.username], e.target.checked)} /></td>
              <td><Person username={a.username} /></td>
              <td><RoleTag role={a.role} /></td>
              <td className={a.joined ? '' : 'soft'}>{a.joined ? dateText(a.joined) : 'Not recorded'}</td>
              <td className={a.activity === 'week' || a.activity === 'month' ? '' : 'soft'}>{a.activity ? ACTIVE[a.activity] : 'Not known'}</td>
              <td className="number">{sizeText(a.bytes)}</td>
              <td><Status suspended={a.suspended} /></td>
              <td><Button kind="icon" icon="right" data-open={a.username} aria-label={`Details of ${a.username}`} onClick={() => open(a.username)} /></td>
            </tr>
          ))}</tbody>
        </table>
        {!all.length && <Empty icon="search" title="No accounts match">Try another name, or choose All.</Empty>}
        {pages > 1 && <div className="pager"><span className="soft">{number(at * PER_PAGE + 1)} to {number(at * PER_PAGE + shown.length)} of {number(all.length)}</span><Button id="before" icon="left" disabled={!at} onClick={() => setPage(at - 1)}>Previous</Button><Button id="after" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>Next<Icon name="right" /></Button></div>}
      </Card>
      <p className="soft foot">Photos are encrypted, so they appear only for people in your own contacts and groups. Messages, contacts, groups and devices are never shown here.</p>
    </>
  );
}

/** Aik account ki patti, dayein taraf se. */
export function Drawer({ username, close }: { username: string; close(): void }) {
  const { data, me } = useDesk();
  const deeds = useDeeds();
  const box = useRef<HTMLDialogElement>(null);
  const a = data.accounts.find((x) => x.username === username);
  useEffect(() => { box.current?.showModal(); }, []);
  const gone = !a;
  useEffect(() => { if (gone) close(); }, [gone, close]); // abhi abhi delete hua
  if (!a) return null;
  const may = canTouch(data.role, me, a);
  const reports = data.reports.filter((r) => r.username === username);
  const log = data.server?.log.filter((l) => l.target === username).slice(0, 5) ?? [];
  const facts: [string, React.ReactNode][] = [
    ['Status', <Status key="s" suspended={a.suspended} />], ['Created', a.joined ? dateText(a.joined) : 'Not recorded'], ['Last active', a.activity ? ACTIVE[a.activity] : 'Not known'],
    ['Files', sizeText(a.bytes)], ['Reports', number(reports.length)],
  ];
  return (
    <dialog ref={box} id="drawer" className="drawer" aria-labelledby="drawer-name" onCancel={(e) => { e.preventDefault(); close(); }} onPointerDown={(e) => { if (e.target === box.current && e.clientX < box.current.getBoundingClientRect().left) close(); }}>
      <Button id="drawer-close" kind="icon" icon="close" aria-label="Close" onClick={close} />
      <div className="drawer-head"><Face username={username} name={a.name} big /><h2 id="drawer-name" dir="auto">{a.name}</h2><p className="soft">@{username}</p>{a.role && <RoleTag role={a.role} />}</div>
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {data.role === 'owner' && a.role !== 'owner' && <section><h3>Role</h3>
        <Tabs id="role" label="Role" value={a.role ?? 'member'} onChange={(v: Role | 'member') => { if (v !== (a.role ?? 'member')) void deeds.setRole(username, v === 'member' ? null : v); }} options={[['member', 'Member'], ['moderator', ROLES.moderator], ['admin', ROLES.admin]]} />
        {a.suspended && <p className="soft">Allow this account again before giving it a role.</p>}</section>}
      {may ? <section className="acts"><h3>Actions</h3>
        <Button icon="exit" id="one-logout" onClick={() => void deeds.logOut([username])}>Log out everywhere</Button>
        {a.suspended ? <Button icon="check" id="one-allow" onClick={() => void deeds.allow([username])}>Allow again</Button> : <Button icon="stop" id="one-suspend" onClick={() => void deeds.suspend([username])}>Suspend</Button>}
        {RANK[data.role] >= RANK.admin && <Button icon="bin" id="one-delete" kind="danger" onClick={() => void deeds.remove(username)}>Delete account</Button>}
      </section> : <p className="soft foot">{username === me ? 'This is your own account.' : 'You cannot change this account: its role is the same as yours or higher.'}</p>}
      {reports.length > 0 && <section><h3>Reports</h3><ul className="rows">{reports.map((r) => <li key={r.id}><span className="who"><span dir="auto">{r.reason}</span><small>By {r.reporter}, {agoText(r.ts)}</small></span></li>)}</ul></section>}
      {log.length > 0 && <section><h3>History</h3><ul className="rows">{log.map((l) => <li key={l.id}><Line line={l} /><span className="soft">{agoText(l.ts)}</span></li>)}</ul></section>}
    </dialog>
  );
}
