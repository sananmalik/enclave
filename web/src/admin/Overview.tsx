import { useState } from 'react';
import { Chart } from './Chart';
import { agoText, changeOf, count, DAY, GB, greeting, joinedIn, number, RANGES, rank, sizeText, slotsFor, spanText, timeText, valuesFor, type Range } from './facts';
import { Line } from './Activity';
import { Alerts } from './Logs';
import { useAbout } from './ServerPage';
import { Card, Empty, Here, Icon, Logo, Meter, Person, RoleTag, Tabs, useDesk } from './ui';

interface Sign { name: string; say: string; state: 'good' | 'bad' | 'off'; href?: string }
/** Server ka haal aik nazar mein. Jo theek nahi woh sab se upar. */
function useSigns(): Sign[] {
  const { data: { reports, server, files, text, most, free, version } } = useDesk();
  const about = useAbout();
  const full = Math.max(files, text) / most;
  const newer = about?.update ? about.releases[0]?.version : undefined;
  const list: Sign[] = [{ name: 'Reports', say: reports.length ? `${number(reports.length)} to review` : 'Nothing waiting', state: reports.length ? 'bad' : 'good', href: '#reports' }];
  if (server) {
    const { backup, backupFailed, backingUp } = server;
    const late = backup !== null && backup < Date.now() - 2 * DAY;
    list.push({ name: 'Backup', href: '#server', ...(backup === null ? { say: 'Turned off', state: 'off' } : backingUp ? { say: 'Being made now', state: 'good' } : backupFailed ? { say: 'The last one did not finish', state: 'bad' } : { say: backup ? agoText(backup) : 'None yet', state: late ? 'bad' : 'good' }) });
  }
  const page = server ? '#server' : undefined;
  if (server?.mail) {
    const { today, daily, month, monthly, failed } = server.mail;
    const spent = (!!daily && today >= daily - 20) || (!!monthly && month >= monthly - 20);
    list.push({ name: 'Emails today', href: page, ...(failed ? { say: 'The last one was not sent', state: 'bad' } : { say: daily ? `${number(today)} of ${number(daily)}` : number(today), state: spent ? 'bad' : 'good' }) });
  }
  if (server) list.push({ name: 'Errors in the last day', say: number(server.faults), state: server.faults ? 'bad' : 'good', href: '#log' });
  if (free !== null) list.push({ name: 'Disk', say: `${sizeText(free)} free`, state: free < GB ? 'bad' : 'good', href: page });
  list.push({ name: 'Space for files and messages', say: `${Math.round(full * 100)}% used`, state: full > 0.9 ? 'bad' : 'good', href: page });
  if (server) list.push({ name: 'Running for', say: spanText(Date.now() - server.started), state: 'good', href: page });
  list.push({ name: 'Version', say: newer ? `${newer} is out` : version, state: newer ? 'off' : 'good', href: page });
  return list.sort((a, b) => Number(b.state === 'bad') - Number(a.state === 'bad'));
}

function Hero({ signs }: { signs: Sign[] }) {
  const { data: { accounts, reports, server, online }, me } = useDesk();
  const bad = signs.filter((s) => s.state === 'bad').length + (server?.alerts.length ?? 0);
  const first = (accounts.find((a) => a.username === me)?.name ?? me).trim().split(/\s+/)[0];
  return (
    <section className="hero">
      <Logo calm={!bad} />
      <div><h2>{greeting(new Date().getHours())}, <span dir="auto">{first}</span></h2>
        <p>{bad ? `${count(bad, 'thing')} ${bad === 1 ? 'needs' : 'need'} your attention.` : 'Everything is running well.'} {online === 1 ? '1 person is' : `${number(online)} people are`} online.</p></div>
      <div className="acts">
        {reports.length > 0 && <a className="button lamp" href="#reports"><Icon name="reports" />Review {count(reports.length, 'report')}</a>}
        {server && <><a className="button" href="#invites"><Icon name="invite" />Invite someone</a><a className="button" href="#announcement"><Icon name="announce" />Announce</a></>}
      </div>
    </section>
  );
}

/** Chhoti si lakeer: sirf rukh dikhane ko, number bare graph mein hain. */
function Spark({ values }: { values: (number | null)[] }) {
  const known = values.flatMap((v, i) => (v === null ? [] : [[i, v] as const]));
  if (known.length < 2) return <svg className="spark" aria-hidden="true" />;
  const top = Math.max(1, ...known.map(([, v]) => v));
  return <svg className="spark" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><path d={known.map(([i, v], n) => `${n ? 'L' : 'M'}${((i / (values.length - 1)) * 100).toFixed(1)} ${(24 - (v / top) * 21).toFixed(1)}`).join('')} /></svg>;
}
const Change = ({ by }: { by: number | null }) => (by === null ? null : <span className="change" title="Compared with the same number of days before, without today"><Icon name={by > 0 ? 'up' : by < 0 ? 'down' : 'same'} />{Math.abs(by)}%<span className="hidden">{by > 0 ? 'more' : by < 0 ? 'less' : 'change'} than before</span></span>);

type Metric = 'active' | 'messages' | 'joined' | 'space';
/** Upar chaar number, neeche un mein se aik ka bara graph. */
function Numbers() {
  const { data } = useDesk();
  const { accounts, days, today } = data;
  const [range, setRange] = useState<Range>('month');
  const [on, setOn] = useState<Metric>('active');
  const slots = slotsFor(range, today);
  const span = `last ${RANGES[range]}`;
  const each = range === 'quarter' ? 'by week' : range === 'year' ? 'by month' : 'by day';
  const daily = range === 'week' || range === 'month';
  const sum = (list: (number | null)[]) => list.reduce<number>((n, v) => n + (v ?? 0), 0);
  const active = valuesFor(slots, days, 'active', 'average', today);
  const messages = valuesFor(slots, days, 'messages', 'sum', today);
  const joined = joinedIn(slots, accounts, today);
  const space = valuesFor(slots, days, 'space', 'last', today);
  const used = data.files + data.text;
  const full = days.filter((d) => d.day >= slots[0]!.from && d.day < today); // aaj adhoora hai: ausat mein nahi
  const usual = full.length ? Math.round(full.reduce((n, d) => n + d.active, 0) / full.length) : (days.at(-1)?.active ?? 0);
  const metrics: Record<Metric, { name: string; big: string; small: string; by: number | null; title: string; note: string; unit: string; kind: 'line' | 'bars'; values: (number | null)[]; format(n: number): string; whole: boolean }> = {
    active: { name: 'Active people', big: number(usual), small: full.length ? 'on a usual day' : 'so far today', by: changeOf(days, 'active', range, today), title: 'People active', note: `${daily ? 'Each day' : 'Average per day'}, ${span}`, unit: 'People', kind: 'line', values: active, format: number, whole: true },
    messages: { name: 'Messages', big: number(sum(messages)), small: 'counted, never read', by: changeOf(days, 'messages', range, today), title: 'Messages sent', note: `${each[0]!.toUpperCase()}${each.slice(1)}, ${span}`, unit: 'Messages', kind: 'bars', values: messages, format: number, whole: true },
    joined: { name: 'New accounts', big: number(sum(joined)), small: `${number(accounts.length)} in total`, by: null, title: 'New accounts', note: `${each[0]!.toUpperCase()}${each.slice(1)}, ${span}`, unit: 'Accounts', kind: 'bars', values: joined, format: number, whole: true },
    space: { name: 'Space used', big: sizeText(used), small: 'files and messages', by: null, title: 'Space used', note: `Files and messages, ${span}`, unit: 'Space', kind: 'line', values: space, format: sizeText, whole: false },
  };
  const m = metrics[on];
  return (
    <section className="card numbers">
      <div className="numbers-top"><h2>The last {RANGES[range]}</h2><Tabs id="range" label="Period" value={range} onChange={setRange} options={Object.entries(RANGES) as [Range, string][]} /></div>
      <div className="metrics" role="group" aria-label="Number to show">{(Object.keys(metrics) as Metric[]).map((id) => (
        <button key={id} type="button" data-metric={id} aria-pressed={id === on} onClick={() => setOn(id)}>
          <span className="metric-name">{metrics[id].name}</span><strong>{metrics[id].big}<Change by={metrics[id].by} /></strong><small>{metrics[id].small}</small><Spark values={id === 'space' ? metrics[id].values : metrics[id].values.slice(0, -1)} />
        </button>))}</div>
      <Chart key={on} id="chart" title={m.title} note={m.note} unit={m.unit} kind={m.kind} slots={slots} values={m.values} format={m.format} whole={m.whole} open={on !== 'space'} />
      {days[0] && slots[0]!.from < days[0].day && on !== 'joined' && <p className="soft foot">Counting started on {new Date(`${days[0].day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
    </section>
  );
}

export function Overview() {
  const { data } = useDesk();
  const { accounts, server, here } = data;
  const signs = useSigns();
  const now = Date.now();
  const newest = [...accounts].filter((a) => a.joined).sort((a, b) => b.joined! - a.joined!).slice(0, 5);
  const heavy = [...accounts].filter((a) => a.bytes).sort((a, b) => b.bytes - a.bytes).slice(0, 5);
  const team = accounts.filter((a) => a.role).sort((a, b) => Number(here.includes(b.username)) - Number(here.includes(a.username)) || rank(b.role) - rank(a.role)).slice(0, 5);
  return (
    <>
      <Alerts />
      <Hero signs={signs} />
      <div className="split">
        <Numbers />
        <div className="beside"><Card title="Server health" className="health"><ul id="health">{signs.map((s) => {
          const inside = <><span className={`sign ${s.state}`}><Icon name={s.state === 'bad' ? 'warn' : s.state === 'off' ? 'info' : 'check'} /></span><span>{s.name}</span><b>{s.say}</b></>;
          return <li key={s.name} className={s.state}>{s.href ? <a href={s.href}>{inside}</a> : <div>{inside}</div>}</li>;
        })}</ul></Card>
          <Card title="Your team" side={<a href="#roles">Team</a>}><ul id="team" className="rows">{team.map((a) => <li key={a.username}><Person username={a.username} open />{here.includes(a.username) ? <Here /> : <RoleTag role={a.role} />}</li>)}</ul></Card></div>
      </div>
      <div className="cards">
        {server && <Card title="Latest activity" side={<a href="#activity">Activity log</a>}>{server.log.length ? <ul className="rows">{server.log.slice(0, 5).map((l) => <li key={l.id}><Line line={l} /><span className="soft">{agoText(l.ts, now)}</span></li>)}</ul> : <Empty icon="activity" title="Nothing yet">What the team does here is listed.</Empty>}</Card>}
        <Card title="Newest accounts" side={<a href="#accounts">All accounts</a>}>{newest.length ? <ul className="rows">{newest.map((a) => <li key={a.username}><Person username={a.username} open /><span className="soft" title={timeText(a.joined!)}>{agoText(a.joined!, now)}</span></li>)}</ul> : <Empty icon="accounts" title="No new accounts" />}</Card>
        <Card title="Most space used" note="Size of the files they sent">{heavy.length ? <ul className="rows heavy">{heavy.map((a) => <li key={a.username}><Person username={a.username} open /><span className="weight"><b>{sizeText(a.bytes)}</b><Meter part={a.bytes / heavy[0]!.bytes} label={`Compared with ${heavy[0]!.name}`} plain /></span></li>)}</ul> : <Empty icon="disk" title="No files yet" />}</Card>
      </div>
    </>
  );
}
