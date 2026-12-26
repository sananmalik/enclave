// Admin ka safha. Sirf woh jo server chalane ke liye chahiye: kaun kaun hai, kitni jagah, shikayatein.
// Server is se zyada bhejta hi nahi: na dost, na groups, na devices, na kisi ki asal last seen.
import { useEffect, useMemo, useState } from 'react';
import { FILTERS, pickAccounts, type Account, type Activity, type Filter } from '../lib/accounts';
import { dayName, sizeText } from '../lib/format';
import { toast } from '../lib/motion';
import { api, errorText } from '../lib/net';
import { removePerson } from '../state/actions';
import { ask, set, useMe } from '../state/store';
import { resync } from '../state/sync';
import type { Stub } from '../types';
import { whenText } from '../screens/Message';
import { Button, Face, Icon, PersonLine } from '../ui/basics';
import { LinesGhost } from '../ui/Ghost';

interface Data {
  join: 'open' | 'invite'; maxUsers: number; accounts: Account[]; invites: number;
  files: number; text: number; most: number; free: number | null; backup: number | null;
  reports: (Stub & { id: number; reason: string; reporter: string; ts: number })[];
}
const SEEN: Record<Exclude<Activity, null>, string> = { week: 'This week', month: 'This month', old: 'Over a month ago', hidden: 'Hidden by them' };
const DAY = 86_400_000;
/** Settings mein hadd MB mein likhi jati hai (5000): use 5 GB hi dikhana hai. */
const GB = 1048576 * 1000;
const room = (n: number) => (n >= GB ? `${(n / GB).toFixed(1).replace('.0', '')} GB` : n ? sizeText(n) : '0 MB');

const TABS = [['accounts', 'Accounts'], ['reports', 'Reports'], ['server', 'Server']] as const;
type Tab = (typeof TABS)[number][0];

export function Admin() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>('accounts');
  const load = () => api<Data>('admin').then((d) => { setData(d); return d; });
  useEffect(() => {
    load().then((d) => { if (d.reports.length) setTab('reports'); }, (e: unknown) => { set({ info: null }); toast(errorText(e)); });
  }, []);
  /** Hukm bhejo, phir taaza haal. Ghalti ho to bhi asal haal dikhe. */
  const act = async (path: string, body: object, done?: string) => {
    try { await api(path, body); if (done) toast(done); } catch (e) { toast(errorText(e)); }
    await load().catch(() => {});
  };
  if (!data) return <LinesGhost count={5} />;
  const week = data.accounts.filter((a) => a.activity === 'week').length;
  const fresh = data.accounts.filter((a) => a.joined && a.joined > Date.now() - 30 * DAY).length;
  return (
    <div className="admin">
      <div className="admin-tiles">
        <p><strong>{data.accounts.length}</strong><span>{data.accounts.length === 1 ? 'Account' : 'Accounts'}</span></p>
        <p><strong>{week}</strong><span>Active this week</span></p>
        <p><strong>{fresh}</strong><span>New in 30 days</span></p>
      </div>
      <div className="library-tabs admin-tabs" role="tablist" aria-label="Admin pages" onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        const next = TABS[(TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length]![0];
        setTab(next);
        e.currentTarget.querySelector<HTMLElement>(`[data-tab=${next}]`)?.focus();
      }}>
        {TABS.map(([id, label]) => (
          <Button key={id} role="tab" data-tab={id} id={`admin-${id}`} aria-controls="admin-panel" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
            {label}{id === 'reports' && data.reports.length > 0 && <b className="admin-count">{data.reports.length}</b>}
          </Button>
        ))}
      </div>
      <div key={tab} id="admin-panel" className="admin-panel" role="tabpanel" aria-labelledby={`admin-${tab}`}>
        {tab === 'accounts' ? <Accounts data={data} act={act} reload={load} /> : tab === 'reports' ? <Reports data={data} act={act} reload={load} /> : <Server data={data} act={act} change={(d) => setData({ ...data, ...d })} />}
      </div>
    </div>
  );
}
interface Part { data: Data; act(path: string, body: object, done?: string): Promise<void>; reload(): Promise<unknown> }

const sure = (name: string) => ask(`Suspend ${name}? They are logged out everywhere and cannot log in until you allow it again. Nothing is deleted.`, 'Suspend');
const SHOWN = 30;
function Accounts({ data, act, reload }: Part) {
  const [word, setWord] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [most, setMost] = useState(SHOWN);
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => pickAccounts(data.accounts, filter, word), [data.accounts, filter, word]);
  return (
    <>
      {data.accounts.length > 5 && <input id="admin-find" className="admin-find" type="search" dir="auto" autoComplete="off" autoCapitalize="none" placeholder="Search by name or username" aria-label="Search accounts" value={word} onChange={(e) => { setWord(e.target.value); setMost(SHOWN); }} />}
      <div className="admin-filters" role="group" aria-label="Show">
        {FILTERS.map(([id, label]) => <Button key={id} data-filter={id} aria-pressed={filter === id} onClick={() => { setFilter(id); setMost(SHOWN); }}>{label}</Button>)}
      </div>
      {!list.length && <p className="hint admin-none">{word ? 'No account matches.' : filter === 'quiet' ? 'Nobody has been away for over a month.' : filter === 'suspended' ? 'No account is suspended.' : 'Nobody has files on the server.'}</p>}
      {list.slice(0, most).map((a) => (
        <Row key={a.username} account={a} files={filter === 'files'} reports={data.reports.filter((r) => r.username === a.username).length}
          open={open === a.username} onOpen={() => setOpen(open === a.username ? null : a.username)} act={act} reload={reload} />
      ))}
      {list.length > most && <Button className="line admin-more" onClick={() => setMost(most + 100)}>Show more ({list.length - most})</Button>}
      <p className="hint admin-note"><Icon name="lock" /><span>You cannot see anyone’s messages, contacts, groups or devices.</span></p>
    </>
  );
}
function Row({ account: a, files, reports, open, onOpen, act, reload }: { account: Account; files: boolean; reports: number; open: boolean; onOpen(): void } & Omit<Part, 'data'>) {
  const me = useMe();
  const fixed = a.isAdmin || a.username === me.username;
  const suspend = async () => {
    if (!a.suspended && !await sure(a.name)) return;
    await act('suspend', { username: a.username, on: !a.suspended }, a.suspended ? `${a.name} can log in again.` : `${a.name} is suspended.`);
  };
  const logOut = async () => {
    if (await ask(`Log ${a.name} out on every device? They can log in again with their password.`, 'Log out')) await act('log-out-user', { username: a.username }, `${a.name} is logged out everywhere.`);
  };
  return (
    <div className={`admin-row${open ? ' shown' : ''}${a.suspended ? ' off' : ''}`} data-account={a.username}>
      <Button className="person" aria-expanded={open} onClick={onOpen}>
        <Face username={a.username} />
        <span className="row-main"><strong className="cut" dir="auto">{a.name}</strong><small className="cut">@{a.username}</small></span>
        {a.suspended ? <small className="admin-tag bad">Suspended</small> : files ? <small>{room(a.bytes)}</small> : a.isAdmin ? <small className="admin-tag">Admin</small> : a.activity === 'old' ? <small>Inactive</small> : null}
        <Icon name="down" />
      </Button>
      {open && (
        <div className="admin-more-of">
          <dl className="stats">
            <dt>Joined</dt><dd>{a.joined ? dayName(a.joined) : 'Not recorded'}</dd>
            <dt>Last active</dt><dd>{a.activity ? SEEN[a.activity] : 'Not known'}</dd>
            <dt>Files on the server</dt><dd>{room(a.bytes)}</dd>
            {reports > 0 && <><dt>Open reports</dt><dd>{reports}</dd></>}
          </dl>
          {!fixed && (
            <div className="row">
              {!a.suspended && <Button className="quiet" data-do="logout" onClick={() => void logOut()}>Log out everywhere</Button>}
              <Button className="quiet" data-do="suspend" onClick={() => void suspend()}>{a.suspended ? 'Allow again' : 'Suspend'}</Button>
              <Button className="quiet danger" data-do="remove" onClick={() => void removePerson(a).then((done) => { if (done) { toast(`${a.name}’s account is deleted.`); void reload(); } })}>Delete account</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Reports({ data, act, reload }: Part) {
  if (!data.reports.length) return <div className="library-empty"><span className="tile-icon"><Icon name="shield" /></span><strong>No reports</strong><p className="hint">When someone reports a person, it appears here.</p></div>;
  return (
    <div className="admin-reports">
      {data.reports.map((r) => {
        const who = data.accounts.find((a) => a.username === r.username);
        return (
          <div key={r.id} className="contact">
            <PersonLine person={r} />
            <p dir="auto">{r.reason}</p>
            <small className="hint">Reported by @{r.reporter}, {whenText(r.ts)}</small>
            <div className="row">
              <Button className="quiet" onClick={() => void act('dismiss', { id: r.id }).then(resync)}>Dismiss</Button>
              {who && !who.isAdmin && <>
                {who.suspended ? <small className="admin-tag bad">Suspended</small> : <Button className="quiet" onClick={() => void sure(r.name).then((yes) => { if (yes) void act('suspend', { username: r.username, on: true }, `${r.name} is suspended.`); })}>Suspend</Button>}
                <Button className="quiet danger" onClick={() => void removePerson(r).then((done) => { if (done) void reload().then(resync); })}>Delete account</Button>
              </>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const Bar = ({ label, used, most }: { label: string; used: number; most: number }) => (
  <div className={`admin-bar${used > most * 0.9 ? ' full' : ''}`}>
    <p><span>{label}</span><small>{room(used)} of {room(most)}</small></p>
    <div className="library-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, used / (most || 1))})` }} /></div>
  </div>
);
function Server({ data, act, change }: Omit<Part, 'reload'> & { change(d: Partial<Data>): void }) {
  const open = data.join === 'open';
  const setJoin = async () => { const join = open ? 'invite' : 'open'; change({ join }); await act('join-mode', { join }); await resync().catch(() => {}); };
  const late = data.backup !== null && data.backup < Date.now() - 2 * DAY;
  return (
    <>
      <div className="lines">
        <h3>New accounts</h3>
        <Button id="admin-join" className="line" role="switch" aria-checked={open} onClick={() => void setJoin()}><Icon name="group" /><span>Anyone can create an account</span><i className="switch" /></Button>
        <p className="hint admin-hint">{open ? 'Turn this off to accept only people with an invite link.' : 'New accounts need an invite link from you.'} {data.accounts.length} of {data.maxUsers.toLocaleString('en')} places are used.</p>
        <div className="line device"><Icon name="link" /><span>Unused invite links<br /><small>{data.invites ? `${data.invites} still open` : 'None'}</small></span>
          {data.invites > 0 && <Button id="admin-invites" className="quiet" onClick={() => void ask('Cancel every invite link that has not been used yet? They stop working at once.', 'Cancel links').then((yes) => { if (yes) void act('cancel-invites', {}, 'The unused links are cancelled.'); })}>Cancel all</Button>}</div>
      </div>
      <div className="lines">
        <h3>Space</h3>
        <Bar label="Files" used={data.files} most={data.most} />
        <Bar label="Messages" used={data.text} most={data.most} />
        {data.free !== null && <p className={`line${data.free < GB ? ' danger' : ''}`}><Icon name="folder" /><span>Free on the disk</span><small>{room(data.free)}</small></p>}
      </div>
      <div className="lines">
        <h3>Safety</h3>
        <p className={`line${late ? ' danger' : ''}`}><Icon name="shield" /><span>Last backup</span><small>{data.backup === null ? 'Backups are off' : data.backup ? whenText(data.backup) : 'None yet'}</small></p>
        <p className="line"><Icon name="info" /><span>Version</span><small>{__VERSION__}</small></p>
      </div>
    </>
  );
}
