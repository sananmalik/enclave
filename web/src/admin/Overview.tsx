import { useState, type CSSProperties } from 'react';
import { deviceName } from '../lib/format';
import { ipText, placeText, whatOf, type Tone } from '../lib/watch';
import { Change, Count, Frame, Graph, Heat, Legend, Ranks, Spark } from './Chart';
import { agoText, count, didText, greeting, number, rank, RANGES, sizeText, timeText, type Range } from './facts';
import { Alerts } from './Logs';
import { browsersOf, heatOf, loginGraph, measure, placesOf, signsOf, type Metric, type Sign } from './numbers';
import { ReportDialog } from './Report';
import { SaveDialog } from './Save';
import { tableOf, type Block, type Paper, type TilesBlock } from './paper';
import type { Insights } from './server';
import { Space, useAbout } from './ServerPage';
import { isGone, nameOf, useData, useKept } from './store';
import { Waiting } from './table';
import { Button, Card, Empty, Face, Here, Icon, Logo, Meter, Person, RoleTag, Tabs, useDesk, type IconName } from './ui';

function Hero({ signs, range, setRange, report }: { signs: Sign[]; range: Range; setRange(r: Range): void; report(): void }) {
  const { data: { waiting, server }, me } = useDesk();
  const bad = signs.filter((s) => s.state === 'bad').length + (server?.alerts.length ?? 0);
  return (
    <section className="hero">
      <Logo calm={!bad} />
      <div><h2>{greeting(new Date().getHours())}, <span dir="auto">{nameOf(me).trim().split(/\s+/)[0]}</span></h2>
        <p>{bad ? `${count(bad, 'thing')} ${bad === 1 ? 'needs' : 'need'} your attention.` : 'Everything is running well.'}</p></div>
      <div className="acts">
        {waiting > 0 && <a className="button lamp" href="#reports"><Icon name="reports" />Review {count(waiting, 'report')}</a>}
        <Tabs id="range" label="Period" value={range} onChange={setRange} options={Object.entries(RANGES) as [Range, string][]} />
        <Button id="report" icon="file" onClick={report}>Export report</Button>
      </div>
    </section>
  );
}

const ICON: Record<Metric, IconName> = { active: 'accounts', messages: 'messages', joined: 'add', space: 'disk' };
interface Event { key: string; ts: number; tone: Tone; icon?: IconName; who: string | null; text: string; more: string | null; times: number }
/** Abhi ka haal: kitne log, aur jo abhi abhi hua. Khud chalta rehta hai. */
function Now() {
  const { data, live, open } = useDesk();
  const { online, here, server } = data;
  const now = Date.now();
  const list: Event[] = server ? [
    ...server.log.map((l) => ({ key: `a${l.id}`, ts: l.ts, tone: 'note' as const, icon: 'activity' as const, who: l.who, text: didText(l), more: l.target ? nameOf(l.target) : null, times: 1 })),
    ...server.logins.map((l) => { const [text, tone] = whatOf(l); return { key: `s${l.id}`, ts: l.ts, tone, who: l.username ?? null, text: text[0]!.toLowerCase() + text.slice(1), more: [deviceName(l.device), placeText(l.place) ?? ipText(l.ip!)].join(', '), times: 1 }; }),
  ].sort((a, b) => b.ts - a.ts).reduce<Event[]>((all, e) => { // aik hi banda wohi kaam baar baar: aik qatar, ginti ke sath
    const last = all.at(-1);
    if (last && last.who === e.who && last.text === e.text && last.more === e.more) last.times++; else all.push(e);
    return all;
  }, []).slice(0, 7) : [];
  return (
    <Card className="now" title="Right now" side={<span className={`live${live ? ' on' : ''}`} title={live ? 'Changes appear by themselves' : 'Updates once a minute'}><i />{live ? 'Live' : 'Every minute'}</span>}>
      <p className="online"><strong><Count n={online} /></strong><span>{online === 1 ? 'person is' : 'people are'} online{here.length > 1 && <small>{here.length} of the team are in the portal</small>}</span></p>
      {!server ? <Space data={data} /> : (list.length ? <ul className="feed" id="feed">{list.map((e) => <li key={e.key}>
        {e.who ? <Face username={e.who} /> : <span className={`mark ${e.tone}`}><Icon name="warn" /></span>}
        <span className="who"><span>{e.who ? (isGone(e.who) ? <strong>{e.who}</strong> : <button type="button" onClick={() => open(e.who!)}><strong dir="auto">{nameOf(e.who)}</strong></button>) : <strong>Someone</strong>} <span className={e.tone === 'bad' ? 'bad' : ''}>{e.text}</span>{e.times > 1 && <span className="soft">, {e.times} times</span>}</span>{e.more && <small dir="auto">{e.more}</small>}</span>
        <time dateTime={new Date(e.ts).toISOString()} title={timeText(e.ts)}>{agoText(e.ts, now)}</time></li>)}</ul> : <Empty icon="activity" title="Quiet so far">Logins and what the team does appear here at once.</Empty>)}
    </Card>
  );
}
const browserIcon = (name: string) => <Icon name={/Android|iOS|app/.test(name) ? 'phone' : name === 'Other' || name.startsWith('Unknown') ? 'info' : 'screen'} />;

export function Overview() {
  const { data, by } = useDesk();
  const about = useAbout();
  const signs = signsOf(data, about);
  const { got: insights } = useData<Insights>('admin-insights');
  const [range, setRange] = useKept<Range>('range', 'month');
  const [on, setOn] = useKept<Metric>('metric', 'active');
  const [saving, setSaving] = useState<Exclude<Block, TilesBlock> | null>(null);
  const [report, setReport] = useState(false);
  const all = measure(data, RANGES[range] ? range : 'month');
  const m = all[on] ?? all.active;
  const [logins, heat, browsers, places] = insights ? [loginGraph(insights, data, range), heatOf(insights), browsersOf(insights), placesOf(insights)] : [null, null, null, null];
  const now = Date.now();
  const { newest, heaviest, here, server } = data;
  const team = data.team.toSorted((a, b) => Number(here.includes(b.username)) - Number(here.includes(a.username)) || rank(b.role) - rank(a.role)).slice(0, 5);
  const paper: Paper | null = saving && { title: saving.title, lines: [`${location.host}. ${saving.note ?? ''}`, by()], blocks: [saving, ...(saving.kind === 'graph' ? [tableOf(saving)] : [])] };
  const started = data.days[0]?.day ?? data.today;
  return (
    <>
      <Alerts />
      <Hero signs={signs} range={range} setRange={setRange} report={() => setReport(true)} />
      <div className="metrics" role="group" aria-label="Number to show">{(Object.keys(all) as Metric[]).map((id, i) => (
        <button key={id} type="button" data-metric={id} aria-pressed={id === on} onClick={() => setOn(id)} style={{ '--i': i } as CSSProperties}>
          <span className="metric-name"><span className="chip"><Icon name={ICON[id]} /></span>{all[id].name}<Change by={all[id].by} /></span>
          <strong><Count n={all[id].n} format={all[id].big} /></strong><small>{all[id].small}</small>
          <Spark values={id === 'space' ? all[id].block.series[0]!.values : all[id].block.series[0]!.values.slice(0, -1)} />
        </button>))}</div>
      <div className="split">
        <section className="card flush main-chart">
          <Frame id="chart" block={m.block} say={m.say} save={setSaving} side={m.block.series.length > 1 && <Legend items={m.block.series.map((s) => [s.look, s.name])} />}><Graph key={`${on} ${range}`} block={m.block} /></Frame>
          {on !== 'joined' && m.block.slots[0]!.from < started && <p className="soft foot">Counting started on {new Date(`${started}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}
        </section>
        <Now />
      </div>
      <div className={server ? 'halves' : 'halves one'}>
        {server && <section className="card flush">{logins ? <Frame id="logins" block={logins.block} say={logins.say} save={setSaving} side={<Legend items={logins.block.series.map((s) => [s.look, s.name])} />}><Graph key={range} block={logins.block} /></Frame> : <Waiting rows={5} />}</section>}
        <section className="card flush">{heat ? <Frame id="hours" block={heat.block} say={heat.say} save={setSaving}><Heat block={heat.block} /></Frame> : <Waiting rows={5} />}</section>
      </div>
      {server && <div className="cards">
        <Card title="Space" note={data.role === 'owner' ? 'The most is set by you' : 'The most is set by the owner'} side={data.role === 'owner' && <a href="#settings">Change</a>}><Space data={data} /></Card>
        <section className="card flush">{browsers ? <Frame id="browsers" block={browsers} save={setSaving}><Ranks block={browsers} icon={browserIcon} /></Frame> : <Waiting rows={4} />}</section>
        <section className="card flush">{places ? <Frame id="places" block={places} save={setSaving}><Ranks block={places} icon={() => <Icon name="globe" />} /></Frame> : <Waiting rows={4} />}</section>
      </div>}
      <div className="cards four">
        <Card title="Server health" className="health"><ul id="health">{signs.map((s) => {
          const inside = <><span className={`sign ${s.state}`}><Icon name={s.state === 'bad' ? 'warn' : s.state === 'off' ? 'info' : 'check'} /></span><span>{s.name}</span><b>{s.say}</b></>;
          return <li key={s.name} className={s.state}>{s.href ? <a href={s.href}>{inside}</a> : <div>{inside}</div>}</li>;
        })}</ul></Card>
        <Card title="Your team" side={<a href="#roles">Team</a>}><ul id="team" className="rows">{team.map((a) => <li key={a.username}><Person username={a.username} open />{here.includes(a.username) ? <Here /> : <RoleTag role={a.role} />}</li>)}</ul></Card>
        <Card title="Newest accounts" side={<a href="#accounts">All accounts</a>}>{newest.length ? <ul id="newest" className="rows">{newest.map((a) => <li key={a.username}><Person username={a.username} open /><span className="soft" title={timeText(a.joined!)}>{agoText(a.joined!, now)}</span></li>)}</ul> : <Empty icon="accounts" title="No new accounts" />}</Card>
        <Card title="Most space used" note="Size of the files they sent">{heaviest.length ? <ul className="rows heavy">{heaviest.map((a) => <li key={a.username}><Person username={a.username} open /><span className="weight"><b>{sizeText(a.bytes)}</b><Meter part={a.bytes / heaviest[0]!.bytes} label={`Compared with ${heaviest[0]!.name}`} plain /></span></li>)}</ul> : <Empty icon="disk" title="No files yet" />}</Card>
      </div>
      <p className="soft foot">These are counts only. Messages, contacts and groups are encrypted or private, and are never shown here. {number(data.counts.all)} accounts, version {data.version}.</p>
      {paper && <SaveDialog what="chart" name={saving!.title.toLowerCase().replaceAll(' ', '-')} title={saving!.title} rows={0} preview={paper} whole={() => Promise.resolve({ paper, rows: 0 })} close={() => setSaving(null)} />}
        {report && <ReportDialog insights={insights} range={range} close={() => setReport(false)} />}
    </>
  );
}
