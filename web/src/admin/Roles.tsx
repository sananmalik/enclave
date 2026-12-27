import { useState } from 'react';
import type { Role } from '../types';
import { useDeeds } from './deeds';
import { count, RANK, rank, ROLES } from './facts';
import type { Account, Page } from './server';
import { urlOf, useData } from './store';
import { useSearch } from './table';
import { Button, Card, Here, Icon, Person, RoleTag, Tabs, useDesk } from './ui';

const CAN: [string, Role][] = [
  ['See accounts and the overview, and export them', 'moderator'], ['Review and dismiss reports', 'moderator'], ['Write team notes about accounts', 'moderator'], ['Suspend accounts and log them out', 'moderator'],
  ['Delete accounts', 'admin'], ['Change who can join, and cancel invite links', 'admin'], ['Publish announcements', 'admin'], ['Start a backup', 'admin'], ['Watch the live monitor', 'admin'], ['See the activity, security and server logs', 'admin'], ['See internet addresses and block them', 'admin'],
  ['Open the full email address of an account', 'owner'],
  ['Change the limits of the server', 'owner'], ['Give and take away roles', 'owner'], ['Hand the server over', 'owner'],
];
const ORDER: Role[] = ['owner', 'admin', 'moderator'];
export function Roles() {
  const { data } = useDesk();
  const deeds = useDeeds();
  const owner = data.role === 'owner';
  const staff = data.team.toSorted((a, b) => rank(b.role) - rank(a.role) || a.name.localeCompare(b.name));
  const [next, setNext] = useState('');
  const heirs = staff.filter((a) => a.role !== 'owner' && !a.suspended);
  return (
    <>
      <div className="two uneven">
        <Card title="Your team" note={count(staff.length, 'person').replace('persons', 'people')}>
          <ul id="staff" className="rows">{staff.map((a) => <li key={a.username} data-staff={a.username}><Person username={a.username} open />{data.here.includes(a.username) && <Here />}
            {owner && a.role !== 'owner' ? <select aria-label={`Role of ${a.username}`} value={a.role!} onChange={(e) => void deeds.setRole(a.username, (e.target.value || null) as Role | null)}><option value="admin">Admin</option><option value="moderator">Moderator</option><option value="">No role</option></select> : <RoleTag role={a.role} />}</li>)}</ul>
        </Card>
        {owner ? <Give /> : <Card title="Your role"><p>You are {data.role === 'admin' ? 'an admin' : 'a moderator'}. Only the owner can give or take away roles.</p></Card>}
      </div>
      <Card title="What each role can do" note="Nobody can act on someone with the same role or a higher one." className="flush">
        <table id="can"><thead><tr><th scope="col">Task</th>{ORDER.map((r) => <th key={r} scope="col">{ROLES[r]}</th>)}</tr></thead>
          <tbody>{CAN.map(([what, needs]) => <tr key={what}><th scope="row">{what}</th>{ORDER.map((r) => <td key={r}>{RANK[r] >= RANK[needs] ? <span className="yes"><Icon name="check" /><span className="hidden">Yes</span></span> : <span className="soft" aria-label="No">–</span>}</td>)}</tr>)}</tbody></table>
      </Card>
      {owner && <Card title="Hand the server over" note="There is always exactly one owner. If you make someone else the owner, you become an admin.">
        {heirs.length ? <div className="acts"><select id="heir" aria-label="New owner" value={next} onChange={(e) => setNext(e.target.value)}><option value="">Choose a person</option>{heirs.map((a) => <option key={a.username} value={a.username}>{a.name} (@{a.username})</option>)}</select>
          <Button id="hand-over" kind="danger" disabled={!heirs.some((a) => a.username === next)} onClick={() => void deeds.handOver(next)}>Make owner</Button></div> : <p className="soft">Give someone a role first. Then you can choose them here.</p>}
      </Card>}
    </>
  );
}

/** Naam likho, shakhs chuno, role do. */
function Give() {
  const deeds = useDeeds();
  const { word, setWord, q, setNow } = useSearch();
  const [chosen, setChosen] = useState<Account | null>(null);
  const [role, setRole] = useState<'admin' | 'moderator'>('moderator');
  const { got, old } = useData<Page<Account>>(urlOf('admin-accounts', { show: 'free', q, size: 5 }));
  const list = word.trim() && q ? got?.rows ?? [] : [];
  return (
    <Card title="Give someone a role">
      {chosen ? <div className="chosen"><Person username={chosen.username} /><Button kind="icon" icon="close" aria-label="Choose someone else" onClick={() => setChosen(null)} /></div> : <>
        <label className="search"><Icon name="search" /><input id="give-find" type="search" placeholder="Search name or username" aria-label="Search for a person" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} /></label>
        {list.length > 0 && <ul className="rows picks">{list.map((a) => <li key={a.username}><button type="button" data-give={a.username} onClick={() => setChosen(a)}><Person username={a.username} /></button></li>)}</ul>}
        {q && word.trim() === q && !old && got && !list.length && <p className="soft">Nobody matches. Suspended accounts cannot get a role.</p>}</>}
      <Tabs id="give-role" label="Role" value={role} onChange={(v) => setRole(v)} options={[['moderator', 'Moderator'], ['admin', 'Admin']]} />
      <Button id="give" kind="main" disabled={!chosen} onClick={() => void deeds.setRole(chosen!.username, role).then((done) => { if (done) { setChosen(null); setNow(''); } })}>Give role</Button>
    </Card>
  );
}
