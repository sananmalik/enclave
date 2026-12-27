// Teen kitabein (logins, server, emails), un ke safhe aur dhoond, aur khatre ki ghanti. Yahan sirf woh aata hai jo server ne 30 din rakha.
import { useEffect, useState, type ReactNode } from 'react';
import { deviceName } from '../lib/format';
import { ipText, placeText, whatOf, type Tone, type Watched } from '../lib/watch';
import { useDeeds } from './deeds';
import { agoText, alertText, clockText, count, dateText, letterText, number, timeText, whyText } from './facts';
import { api, type MailLine, type Page, type ServerLine } from './server';
import { Used } from './ServerPage';
import { Button, Card, Empty, Face, Icon, saveCsv, Tabs, useDesk, type IconName } from './ui';

const entries = (n: number) => `${number(n)} ${n === 1 ? 'entry' : 'entries'}`;
type Query = Record<string, string | number | null>;
const urlOf = (path: string, query: Query) => `${path}?${new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])))}`;
/** Aik safha. Portal taaza ho (har minute, ya kisi kaam ke baad) to yeh bhi; naya aane tak purana dikhta rehta hai. */
function useLog<T>(path: string, query: Query) {
  const { data, trouble } = useDesk();
  const [got, setGot] = useState<Page<T> | null>(null);
  const url = urlOf(path, query);
  useEffect(() => {
    let on = true;
    api<Page<T>>(url).then((p) => { if (on) setGot(p); }, (e: unknown) => { if (on) trouble(e); });
    return () => { on = false; };
  }, [url, data, trouble]);
  return got;
}
/** Likhna ruke to dhoondo, har harf par nahi. */
function useSearch(reset: () => void) {
  const [word, setWord] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => { if (q !== word.trim()) { setQ(word.trim()); reset(); } }, 250); return () => clearTimeout(t); });
  return { word, setWord, q };
}
const SearchBox = ({ word, setWord, hint }: { word: string; setWord(v: string): void; hint: string }) => (
  <label className="search"><Icon name="search" /><input id="log-find" type="search" placeholder={hint} aria-label={hint} autoComplete="off" spellCheck={false} value={word} onChange={(e) => setWord(e.target.value)} /></label>
);
function Pager({ got, page, setPage }: { got: Page<unknown>; page: number; setPage(n: number): void }) {
  const { rows, total, size } = got;
  if (total <= size && !page) return null;
  return <div className="pager"><span className="soft">{rows.length ? `${number(page * size + 1)} to ${number(page * size + rows.length)} of ${number(total)}` : `0 of ${number(total)}`}</span>
    <Button id="before" icon="left" disabled={!page} onClick={() => setPage(page - 1)}>Newer</Button><Button id="after" disabled={(page + 1) * size >= total} onClick={() => setPage(page + 1)}>Older<Icon name="right" /></Button></div>;
}
const When = ({ ts }: { ts: number }) => <time dateTime={new Date(ts).toISOString()} title={timeText(ts)}><span>{clockText(ts)}</span><small>{new Date(ts).toDateString() === new Date().toDateString() ? 'Today' : dateText(ts)}</small></time>;
const SIGN: Record<Tone, IconName> = { good: 'check', note: 'info', bad: 'warn' };
const Mark = ({ tone, icon = SIGN[tone] }: { tone: Tone; icon?: IconName }) => <span className={`mark ${tone}`}><Icon name={icon} /></span>;
/** CSV mein sirf yeh safha nahi, jo bhi dhoonda gaya us ki nayi 2,000 qatarein. */
function Csv<T>({ name, path, query, head, row, off }: { name: string; path: string; query: Query; head: string[]; row(r: T): (string | number | null)[]; off: boolean }) {
  const { trouble } = useDesk();
  return <Button id="log-csv" icon="save" disabled={off} onClick={() => void api<Page<T>>(urlOf(path, { ...query, page: null, size: 2000 })).then((p) => saveCsv(name, [head, ...p.rows.map(row)]), trouble)}>Download CSV</Button>;
}

// ---------- security ----------
type Kind = 'all' | 'logins' | 'wrong' | 'changes' | 'portal' | 'blocked';
const KINDS: [Kind, string][] = [['all', 'Everything'], ['logins', 'Logins'], ['wrong', 'Wrong passwords'], ['changes', 'Password and email'], ['portal', 'Admin portal'], ['blocked', 'Refused']];
const Address = ({ ip, place }: { ip: string; place: string | null }) => <span className="who"><a href={`#security?ip=${encodeURIComponent(ip)}`} title="Show only this address">{ipText(ip)}</a>{place && <small>{placeText(place)}</small>}</span>;

export function Security() {
  const { data, open } = useDesk();
  const deeds = useDeeds();
  const { blocks, keepDays, myIp, oneAddress } = data.server!;
  const [asked] = useState(() => new URLSearchParams(location.hash.split('?')[1])); // #security?ip=…: link se aaye. Naya link naya safha hai
  const [ip, who] = [asked.get('ip'), asked.get('who')];
  const [kind, setKind] = useState<Kind>('all');
  const [page, setPage] = useState(0);
  const { word, setWord, q } = useSearch(() => setPage(0));
  const query = { kind: kind === 'all' ? null : kind, q, ip, who };
  const got = useLog<Watched>('admin-security', { ...query, page });
  const nameOf = (u: string) => data.accounts.find((a) => a.username === u)?.name ?? u;
  const held = ip !== null && blocks.find((b) => b.ip === ip);
  const mayBlock = (x: string) => x !== '' && x !== myIp && !blocks.some((b) => b.ip === x);
  return (
    <>
      {oneAddress && <p id="one-address" className="callout"><Icon name="warn" /><span>Every visitor seems to come from the same address, because a proxy stands in front of the server. Set TRUST_PROXY=1 on the server to see the real ones.</span></p>}
      {(ip || who) && <div className="focus"><Mark tone={held ? 'bad' : 'note'} icon={ip ? 'server' : 'accounts'} /><span className="who"><strong>{ip ? ipText(ip) : nameOf(who!)}</strong><small>{!ip ? 'Only this account is shown' : held ? `Blocked until ${timeText(held.until)}` : ip === myIp ? 'This is your own address' : 'Only this address is shown'}</small></span>
        <span className="acts">{ip && mayBlock(ip) && <Button id="block-this" icon="stop" kind="danger" onClick={() => void deeds.block(ip)}>Block</Button>}{held && <Button icon="check" onClick={() => void deeds.unblock(held.ip)}>Unblock</Button>}{who && <Button icon="accounts" onClick={() => open(who)}>Open account</Button>}<a className="button" id="show-all" href="#security">Show everything</a></span></div>}
      {!ip && !who && <Alerts />}
      {!ip && !who && blocks.length > 0 && <Card title="Blocked addresses" note="Each one opens by itself when its time ends."><ul id="blocks" className="rows">{blocks.map((b) => <li key={b.ip}><span className="who"><a href={`#security?ip=${encodeURIComponent(b.ip)}`}>{ipText(b.ip)}</a><small dir="auto">{[`By ${b.who}`, b.why].filter(Boolean).join('. ')}</small></span><span className="soft end">Until {timeText(b.until)}</span><Button onClick={() => void deeds.unblock(b.ip)}>Unblock</Button></li>)}</ul></Card>}
      <div className="bar logs-bar"><Tabs id="kind" label="Kind" value={kind} onChange={(k) => { setKind(k); setPage(0); }} options={KINDS} /></div>
      <Card className="flush">
        <div className="picked"><SearchBox word={word} setWord={setWord} hint="Search account, address or browser" /><span className="total" role="status">{got && entries(got.total)}</span>
          <Csv<Watched> name="security" path="admin-security" query={query} off={!got?.total} head={['When', 'What', 'Account', 'Address', 'Country', 'Browser']} row={(r) => [timeText(r.ts), whatOf(r)[0], r.username ?? null, ipText(r.ip!), placeText(r.place), deviceName(r.device)]} />
          <Button id="block-new" icon="stop" onClick={() => void deeds.block()}>Block an address</Button></div>
        {got && got.rows.length > 0 && <table id="security" className="log-table"><thead><tr><th scope="col">What happened</th><th scope="col">Account</th><th scope="col">Address</th><th scope="col">Browser</th><th scope="col">When</th><th><span className="hidden">Block</span></th></tr></thead>
          <tbody>{got.rows.map((r) => {
            const [text, tone] = whatOf(r);
            return <tr key={r.id} data-what={r.what}>
              <td><span className={`what${tone === 'bad' ? ' bad' : ''}`}><Mark tone={tone} />{text}</span></td>
              <td>{r.username ? <button type="button" className="person small-face" onClick={() => open(r.username!)}><Face username={r.username} name={nameOf(r.username)} /><strong dir="auto">{nameOf(r.username)}</strong></button> : <span className="soft">{r.what === 'refused' ? 'Not checked' : 'No such account'}</span>}</td>
              <td><Address ip={r.ip!} place={r.place} /></td>
              <td>{deviceName(r.device)}</td><td><When ts={r.ts} /></td>
              <td>{mayBlock(r.ip!) && <Button kind="icon" icon="stop" aria-label={`Block ${ipText(r.ip!)}`} title="Block this address" onClick={() => void deeds.block(r.ip!)} />}</td></tr>;
          })}</tbody></table>}
        <Nothing got={got} icon="shield" asked={!!q || kind !== 'all' || !!ip || !!who}>Logins and wrong passwords are listed here from now on.</Nothing>
        {got && <Pager got={got} page={page} setPage={setPage} />}
      </Card>
      <p className="soft foot">Entries are deleted by themselves after {keepDays} days. Only the owner and admins see this page. When someone types a username that does not exist, it is not saved, because people sometimes type their password there.</p>
    </>
  );
}
const Nothing = ({ got, icon, asked, children }: { got: Page<unknown> | null; icon: IconName; asked: boolean; children: ReactNode }) => (!got ? <p className="soft loading">Loading…</p>
  : got.rows.length ? null : <Empty icon={asked ? 'search' : icon} title={asked ? 'Nothing matches' : 'Nothing yet'}>{asked ? 'Try another word, or choose Everything.' : children}</Empty>);

// ---------- server ----------
const LEVELS = { error: ['Error', 'bad', 'warn'], warning: ['Warning', 'note', 'warn'], info: ['Info', 'good', 'info'] } as const;
const AREAS: Record<string, string> = { server: 'Server', backup: 'Backup', email: 'Email', disk: 'Disk', notifications: 'Notifications' };
export function ServerLog() {
  const { data } = useDesk();
  const [kind, setKind] = useState<'all' | ServerLine['level']>('all');
  const [page, setPage] = useState(0);
  const { word, setWord, q } = useSearch(() => setPage(0));
  const query = { kind: kind === 'all' ? null : kind, q };
  const got = useLog<ServerLine>('admin-server-log', { ...query, page });
  return (
    <>
      <div className="bar"><Tabs id="kind" label="Level" value={kind} onChange={(k) => { setKind(k); setPage(0); }} options={[['all', 'Everything'], ['error', 'Errors'], ['warning', 'Warnings'], ['info', 'Info']]} /></div>
      <Card className="flush">
        <div className="picked"><SearchBox word={word} setWord={setWord} hint="Search the server log" /><span className="total" role="status">{got && entries(got.total)}</span>
          <Csv<ServerLine> name="server-log" path="admin-server-log" query={query} off={!got?.total} head={['First', 'Last', 'Times', 'Level', 'Where', 'What']} row={(r) => [timeText(r.ts), timeText(r.last), r.n, LEVELS[r.level][0], AREAS[r.area] ?? r.area, r.text]} /></div>
        {got && got.rows.length > 0 && <table id="server-log" className="log-table"><thead><tr><th scope="col">Level</th><th scope="col">What happened</th><th scope="col">Where</th><th scope="col">When</th></tr></thead>
          <tbody>{got.rows.map((r) => <tr key={r.id} data-level={r.level}><td><span className={`level ${LEVELS[r.level][1]}`}><Icon name={LEVELS[r.level][2]} />{LEVELS[r.level][0]}</span></td>
            <td className="text">{r.text}{r.n > 1 && <small>{number(r.n)} times since {timeText(r.ts)}</small>}</td><td>{AREAS[r.area] ?? <code>{r.area}</code>}</td><td><When ts={r.last} /></td></tr>)}</tbody></table>}
        <Nothing got={got} icon="lines" asked={!!q || kind !== 'all'}>Restarts, backups and errors are listed here.</Nothing>
        {got && <Pager got={got} page={page} setPage={setPage} />}
      </Card>
      <p className="soft foot">Entries are deleted by themselves after {data.server!.keepDays} days. The same line again within an hour is counted, not repeated.</p>
    </>
  );
}

// ---------- emails ----------
export function Mails() {
  const { data, open } = useDesk();
  const { mail, keepDays } = data.server!;
  const [kind, setKind] = useState<'all' | 'sent' | 'failed'>('all');
  const [page, setPage] = useState(0);
  const { word, setWord, q } = useSearch(() => setPage(0));
  const query = { kind: kind === 'all' ? null : kind, q };
  const got = useLog<MailLine>('admin-mails', { ...query, page });
  return (
    <>
      <div className="two">{mail ? <><Card>{<Used name="Sent today" n={mail.today} most={mail.daily} />}</Card><Card><Used name="Sent this month" n={mail.month} most={mail.monthly} /></Card></>
        : <Card title="Email is turned off"><p className="soft">Set RESEND_API_KEY and MAIL_FROM on the server to turn it on.</p></Card>}</div>
      <div className="bar after"><Tabs id="kind" label="Which emails" value={kind} onChange={(k) => { setKind(k); setPage(0); }} options={[['all', 'Everything'], ['sent', 'Sent'], ['failed', 'Not sent']]} /></div>
      <Card className="flush">
        <div className="picked"><SearchBox word={word} setWord={setWord} hint="Search account or reason" /><span className="total" role="status">{got && count(got.total, 'email')}</span>
          <Csv<MailLine> name="emails" path="admin-mails" query={query} off={!got?.total} head={['When', 'Email', 'Account', 'Address', 'Result']} row={(r) => [timeText(r.ts), letterText(r.kind), r.username, r.address, r.why ? `Not sent: ${r.why}` : 'Sent']} /></div>
        {got && got.rows.length > 0 && <table id="emails" className="log-table"><thead><tr><th scope="col">Email</th><th scope="col">Account</th><th scope="col">Address</th><th scope="col">Result</th><th scope="col">When</th></tr></thead>
          <tbody>{got.rows.map((r) => <tr key={r.id} data-sent={!r.why}><td>{letterText(r.kind)}</td>
            <td>{r.username ? <button type="button" className="button link" onClick={() => open(r.username!)}>{r.username}</button> : <span className="soft">Not created yet</span>}</td><td>{r.address}</td>
            <td><span className="result"><span className={`level ${r.why ? 'bad' : 'good'}`}><Icon name={r.why ? 'warn' : 'check'} />{r.why ? 'Not sent' : 'Sent'}</span>{r.why && <small>{whyText(r.why)} <span className="soft">({r.why})</span></small>}</span></td><td><When ts={r.ts} /></td></tr>)}</tbody></table>}
        <Nothing got={got} icon="mail" asked={!!q || kind !== 'all'}>Every email the server sends is listed here.</Nothing>
        {got && <Pager got={got} page={page} setPage={setPage} />}
      </Card>
      <p className="soft foot">"Sent" means Resend accepted it. Codes are never shown, and addresses only as a hint. Entries are deleted by themselves after {keepDays} days.</p>
    </>
  );
}

// ---------- account ki patti mein ----------
/** Poora pata sirf owner khol sakta hai, aur yeh Activity log mein likha jata hai. */
export function Email({ username, hint }: { username: string; hint: string }) {
  const { data, me, run } = useDesk();
  const [full, setFull] = useState('');
  return <span className="email-hint"><span id="email" dir="ltr">{full || hint}</span>{data.role === 'owner' && !full && <Button id="show-email" kind="link" title={username === me ? undefined : 'This is written in the activity log'} onClick={() => void run(async () => { setFull((await api<{ email: string }>('show-email', { username })).email); })}>Show</Button>}</span>;
}
export function AccountLog({ username }: { username: string }) {
  const got = useLog<Watched>('admin-security', { who: username, size: 5 });
  if (!got?.rows.length) return null;
  return <section id="account-log"><h3>Logins and security <a href={`#security?who=${username}`}>See all</a></h3><ul className="rows">{got.rows.map((r) => <li key={r.id}><span className="who"><span className="what">{whatOf(r)[0]}</span><small>{[deviceName(r.device), placeText(r.place), ipText(r.ip!)].filter(Boolean).join(', ')}</small></span><span className="soft" title={timeText(r.ts)}>{agoText(r.ts)}</span></li>)}</ul></section>;
}

// ---------- khatre ki ghanti ----------
export function Alerts() {
  const { data, me, open } = useDesk();
  const deeds = useDeeds();
  const list = data.server?.alerts ?? [];
  if (!list.length) return null;
  return <ul id="alerts" className="alerts" aria-label="Security alerts">{list.map((a) => {
    const [title, more] = alertText(a, me, (u) => data.accounts.find((x) => x.username === u)?.name ?? u, a.kind === 'team' ? deviceName(a.device) : '');
    return <li key={a.key} data-alert={a.kind} className={a.kind === 'team' ? 'note' : 'bad'}><Mark tone={a.kind === 'team' ? 'note' : 'bad'} icon="shield" /><span className="who"><strong>{title}</strong><span>{more}</span></span>
      <span className="acts">{a.kind === 'ip' ? <><a className="button" href={`#security?ip=${encodeURIComponent(a.ip)}`}>Look</a>{a.ip !== data.server!.myIp && <Button kind="main danger" icon="stop" onClick={() => void deeds.block(a.ip)}>Block</Button>}</>
        : a.kind === 'account' ? <a className="button" href={`#security?who=${a.username}`}>Look</a> : <Button onClick={() => open(a.username)}>Open account</Button>}
        <Button icon="check" onClick={() => void deeds.seen(a.key)}>Seen</Button></span></li>;
  })}</ul>;
}
