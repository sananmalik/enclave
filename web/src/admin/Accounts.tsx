import { useState } from 'react';
import { useDeeds } from './deeds';
import { ACTIVE, canTouch, count, dateText, FILTERS, number, ROLES, sizeText, timeText, type Filter, type Sort } from './facts';
import { SaveButton, type Field } from './Save';
import type { Account, Page } from './server';
import { prefetch, urlOf, useData, useKept } from './store';
import { Nothing, Pager, SearchBox, useSearch } from './table';
import { accountPath, Button, Card, Icon, Menu, Person, RoleTag, Status, Tabs, useDesk } from './ui';

const COLUMNS: [Sort, string, string?][] = [['name', 'Person'], ['role', 'Role'], ['joined', 'Created'], ['activity', 'Last active'], ['bytes', 'Files', 'number'], ['status', 'Status']];
const FIELDS: Field<Account>[] = [
  { id: 'name', label: 'Name', value: (a) => a.name }, { id: 'username', label: 'Username', value: (a) => a.username }, { id: 'role', label: 'Role', value: (a) => (a.role ? ROLES[a.role] : 'Member') },
  { id: 'joined', label: 'Created', kind: 'day', value: (a) => a.joined }, { id: 'activity', label: 'Last active', value: (a) => (a.activity ? ACTIVE[a.activity] : 'Not known') }, { id: 'bytes', label: 'Files', kind: 'size', value: (a) => a.bytes },
  { id: 'status', label: 'Status', value: (a) => (a.suspended ? (a.until ? `Suspended until ${timeText(a.until)}` : 'Suspended') : 'Active') }, { id: 'why', label: 'Reason', off: true, value: (a) => a.why },
];
interface View { q: string; show: Filter; sort: Sort; down: boolean }
const PLAIN: View = { q: '', show: 'all', sort: 'name', down: false };

export function Accounts() {
  const { data, me, open } = useDesk();
  const deeds = useDeeds();
  const [view, setView] = useState(PLAIN);
  const [page, setPage] = useState(0);
  const { word, setWord, q, setNow } = useSearch(() => setPage(0));
  const [size, setSize] = useKept('size', 50);
  const [hidden, setHidden] = useKept<Sort[]>('hidden', []);
  const [views, setViews] = useKept<{ name: string; view: View }[]>('views', []);
  const [naming, setNaming] = useState('');
  const [chosen, setChosen] = useState<ReadonlyMap<string, Account>>(new Map());
  const query = { q, show: view.show === 'all' ? null : view.show, sort: view.sort, down: view.down ? 1 : null, size };
  const at = (n: number) => urlOf('admin-accounts', { ...query, page: n });
  const { got, old } = useData<Page<Account>>(at(page));
  const rows = got?.rows ?? [];
  const change = (to: Partial<View>) => { setView({ ...view, ...to }); setPage(0); setChosen(new Map()); }; // chhupe hue par kabhi kaam na ho
  const use = (v: View) => { setView(v); setNow(v.q); setPage(0); setChosen(new Map()); };
  const mayPick = (a: Account) => canTouch(data.role, me, a);
  const free = rows.filter(mayPick);
  const picked = [...chosen.values()].map((a) => rows.find((r) => r.username === a.username) ?? a);
  const users = picked.map((a) => a.username);
  const pick = (list: Account[], on: boolean) => { const next = new Map(chosen); for (const a of list) if (on) next.set(a.username, a); else next.delete(a.username); setChosen(next); };
  const then = async (work: Promise<boolean>) => { if (await work) setChosen(new Map()); };
  const every = free.length > 0 && free.every((a) => chosen.has(a.username));
  const shown = COLUMNS.filter(([id]) => id === 'name' || !hidden.includes(id));
  const has = (id: Sort) => !hidden.includes(id);
  const now: View = { ...view, q };
  const same = (a: View) => (['q', 'show', 'sort', 'down'] as const).every((k) => a[k] === now[k]);
  const changed = !same(PLAIN);
  return (
    <>
      <div className="bar">
        <SearchBox id="find" word={word} setWord={setWord} hint="Search name or username" />
        <Tabs id="show" label="Which accounts" value={view.show} onChange={(show) => change({ show })} options={(Object.keys(FILTERS) as Filter[]).map((id) => [id, <>{FILTERS[id]} <small>{number(data.counts[id])}</small></>])} />
        {changed && <><span className="total" role="status">{got && count(got.total, 'account')}</span><Button kind="link" id="clear" onClick={() => use(PLAIN)}>Clear</Button></>}
        <span className="bar-end">
          <Menu id="views" icon="star" label="Views" badge={views.length > 0 && <small>{views.length}</small>}>
            {views.length > 0 && <ul className="menu-list">{views.map((v) => <li key={v.name}><button type="button" data-view={v.name} aria-pressed={same(v.view)} onClick={() => use(v.view)}>{v.name}</button><Button kind="icon" icon="bin" aria-label={`Delete the view ${v.name}`} onClick={() => setViews(views.filter((x) => x !== v))} /></li>)}</ul>}
            <form onSubmit={(e) => { e.preventDefault(); const name = naming.trim(); if (name) { setViews([...views.filter((v) => v.name !== name), { name, view: now }].slice(-12)); setNaming(''); } }}>
              <label>Save this search, filter and order<input id="view-name" maxLength={30} placeholder="For example: Quiet people" value={naming} onChange={(e) => setNaming(e.target.value)} /></label>
              <button className="button main" id="view-save" disabled={!naming.trim() || !changed}>Save view</button>{!changed && <small className="soft">Search or choose a filter first.</small>}</form>
          </Menu>
          <Menu id="columns" icon="columns" label="Columns"><fieldset className="menu-checks"><legend>Show these columns</legend>{COLUMNS.slice(1).map(([id, label]) => <label key={id}><input type="checkbox" value={id} checked={has(id)} onChange={(e) => setHidden(e.target.checked ? hidden.filter((h) => h !== id) : [...hidden, id])} />{label}</label>)}</fieldset>
            <label className="menu-size">Rows on a page<select id="size" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}>{[25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select></label></Menu>
          <SaveButton what="accounts" name="accounts" title="Accounts" about={`${view.show === 'all' ? 'Every account' : `Filter: ${FILTERS[view.show]}`}${q ? `, search: ${q}` : ''}`} fields={FIELDS} path="admin-accounts" query={query} first={got} />
        </span>
      </div>
      <Card className={`flush${old ? ' old' : ''}`}>
        {rows.length > 0 && <table id="accounts">
          <thead><tr>
            <th><input type="checkbox" id="pick-all" aria-label="Select every account on this page" disabled={!free.length} checked={every} ref={(e) => { if (e) e.indeterminate = !every && free.some((a) => chosen.has(a.username)); }} onChange={(e) => pick(free, e.target.checked)} /></th>
            {shown.map(([id, label, kind]) => <th key={id} scope="col" className={kind} aria-sort={view.sort === id ? (view.down ? 'descending' : 'ascending') : undefined}>
              <button type="button" id={`by-${id}`} onClick={() => change({ sort: id, down: view.sort === id ? !view.down : id === 'joined' || id === 'bytes' })}>{label}{view.sort === id && <i aria-hidden="true">{view.down ? '↓' : '↑'}</i>}</button></th>)}
            <th><span className="hidden">Details</span></th>
          </tr></thead>
          <tbody>{rows.map((a) => (
            <tr key={a.username} data-account={a.username} className={chosen.has(a.username) ? 'on' : ''} onPointerEnter={() => prefetch(accountPath(a.username))} onClick={(e) => { if (!(e.target as Element).closest('input, button, a') && !String(getSelection())) open(a.username); }}>
              <td><input type="checkbox" id={`pick-${a.username}`} aria-label={`Select ${a.username}`} disabled={!mayPick(a)} checked={chosen.has(a.username)} onChange={(e) => pick([a], e.target.checked)} /></td>
              <td><span className="with-notes"><Person username={a.username} open />{a.noted && <span className="noted" title="Has team notes"><Icon name="note" /><span className="hidden">Has team notes</span></span>}</span></td>
              {has('role') && <td><RoleTag role={a.role} /></td>}
              {has('joined') && <td className={a.joined ? '' : 'soft'}>{a.joined ? dateText(a.joined) : 'Not recorded'}</td>}
              {has('activity') && <td className={a.activity === 'week' || a.activity === 'month' ? '' : 'soft'}>{a.activity ? ACTIVE[a.activity] : 'Not known'}</td>}
              {has('bytes') && <td className="number">{sizeText(a.bytes)}</td>}
              {has('status') && <td><Status suspended={a.suspended} until={a.until} /></td>}
              <td><span className="quick">{mayPick(a) && <><Button kind="icon" icon="exit" data-out={a.username} aria-label={`Log out ${a.username}`} title="Log out everywhere" onClick={() => void deeds.logOut([a.username])} />{a.suspended ? <Button kind="icon" icon="check" aria-label={`Allow ${a.username} again`} title="Allow again" onClick={() => void deeds.allow([a.username])} /> : <Button kind="icon" icon="stop" aria-label={`Suspend ${a.username}`} title="Suspend" onClick={() => void deeds.suspend([a.username])} />}</>}</span>
                <a className="button icon" data-open={a.username} aria-label={`Details of ${a.username}`} href={`#account/${a.username}`}><Icon name="right" /></a></td>
            </tr>
          ))}</tbody>
        </table>}
        <Nothing got={got} icon="accounts" asked={changed} clear={() => use(PLAIN)}>Accounts appear here.</Nothing>
        {got && <Pager got={got} page={page} setPage={setPage} near={(n) => prefetch(at(n))} />}
      </Card>
      <p className="soft foot">Photos are encrypted, so they appear only for people in your own contacts and groups. Messages, contacts and groups are never shown here.</p>
      {users.length > 0 && <div className="float" role="group" aria-label="Selected accounts">
        <b role="status">{number(users.length)} selected</b>
        <Button id="do-logout" icon="exit" onClick={() => void then(deeds.logOut(users))}>Log out</Button>
        <Button id="do-suspend" icon="stop" disabled={!picked.some((a) => !a.suspended)} onClick={() => void then(deeds.suspend(picked.filter((a) => !a.suspended).map((a) => a.username)))}>Suspend</Button>
        <Button id="do-allow" icon="check" disabled={!picked.some((a) => a.suspended)} onClick={() => void then(deeds.allow(picked.filter((a) => a.suspended).map((a) => a.username)))}>Allow again</Button>
        <Button kind="icon" icon="close" aria-label="Clear the selection" title="Clear the selection" onClick={() => setChosen(new Map())} /></div>}
    </>
  );
}
