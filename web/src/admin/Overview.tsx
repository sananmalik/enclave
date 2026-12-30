import { useState, type CSSProperties } from 'react';
import { deviceName } from '../lib/format';
import { ipText, placeText, whatOf, type Tone } from '../lib/watch';
import { Change, Count, Frame, Graph, Heat, Legend, Ranks, Spark } from './Chart';
import { agoText, count, didText, greeting, number, RANGES, shortAgo, timeText, type Range } from './facts';
import { browsersOf, countedIn, heatOf, loginGraph, measure, needsOf, phonesOf, placesOf, signsOf, type Metric, type Need, type Sign } from './numbers';
import { ReportDialog } from './Report';
import { SaveDialog } from './Save';
import { tableOf, type Block, type Paper, type TilesBlock } from './paper';
import type { Insights } from './server';
import { useAbout } from './ServerPage';
import { isGone, nameOf, useData, useKept } from './store';
import { Waiting } from './table';
import { Button, Card, Empty, Face, Icon, Tabs, useDesk, type IconName } from './ui';

export const PERIODS = Object.entries(RANGES) as [Range, string][];
/** Chuna hua period. Purani ya anjaan cheez likhi ho to 30 din. */
export function useRange(): [Range, (r: Range) => void] {
  const [range, setRange] = useKept<Range>('range', 'month');
  return [Object.hasOwn(RANGES, range) ? range : 'month', setRange];
}
/** Kisi graph ko file banana: { save } graph ko do, { dialog } safhe ke aakhir mein. */
export function useSaving() {
  const { by } = useDesk();
  const [saving, setSaving] = useState<Exclude<Block, TilesBlock> | null>(null);
  const paper: Paper | null = saving && { title: saving.title, lines: [`${location.host}. ${saving.note ?? ''}`, by()], blocks: [saving, ...(saving.kind === 'graph' ? [tableOf(saving)] : [])] };
  return { save: setSaving, dialog: paper && <SaveDialog what="chart" name={paper.title.toLowerCase().replaceAll(' ', '-')} title={paper.title} rows={0} preview={paper} whole={() => Promise.resolve({ paper, rows: 0 })} close={() => setSaving(null)} /> };
}

const ICON = { active: 'accounts', messages: 'messages', calls: 'calls', joined: 'add' } satisfies Partial<Record<Metric, IconName>>;
type Shown = keyof typeof ICON;
interface Event { key: string; ts: number; tone: Tone; who: string | null; text: string; more: string | null; times: number }
/** Jo abhi abhi hua. Khud chalta rehta hai. */
function Now() {
  const { data: { server }, live, open } = useDesk();
  const now = Date.now();
  const list: Event[] = [
    ...server!.log.map((l) => ({ key: `a${l.id}`, ts: l.ts, tone: 'note' as const, who: l.who, text: didText(l), more: l.target ? nameOf(l.target) : null, times: 1 })),
    ...server!.logins.map((l) => { const [text, tone] = whatOf(l); return { key: `s${l.id}`, ts: l.ts, tone, who: l.username ?? null, text: text[0]!.toLowerCase() + text.slice(1), more: [deviceName(l.device), placeText(l.place) ?? ipText(l.ip!)].join(', '), times: 1 }; }),
  ].sort((a, b) => b.ts - a.ts).reduce<Event[]>((all, e) => { // aik hi banda wohi kaam baar baar: aik qatar, ginti ke sath
    const last = all.at(-1);
    if (last && last.who === e.who && last.text === e.text && last.more === e.more) last.times++; else all.push(e);
    return all;
  }, []).slice(0, 6);
  return (
    <Card title="Right now" side={<span className={`live${live ? ' on' : ''}`} title={live ? 'Changes appear by themselves' : 'Updates once a minute'}><i />{live ? 'Live' : 'Every minute'}</span>}>
      {list.length ? <ul className="feed" id="feed">{list.map((e) => <li key={e.key}>
        {e.who ? <Face username={e.who} /> : <span className={`mark ${e.tone}`}><Icon name="warn" /></span>}
        <span className="who"><span>{e.who ? (isGone(e.who) ? <strong>{e.who}</strong> : <button type="button" onClick={() => open(e.who!)}><strong dir="auto">{nameOf(e.who)}</strong></button>) : <strong>Someone</strong>} <span className={e.tone === 'bad' ? 'bad' : ''}>{e.text}</span>{e.times > 1 && <span className="soft">, {e.times} times</span>}</span>{e.more && <small dir="auto">{e.more}</small>}</span>
        <time dateTime={new Date(e.ts).toISOString()} title={timeText(e.ts)}>{agoText(e.ts, now).replace(' ago', '')}</time></li>)}</ul> : <Empty icon="activity" title="Quiet so far">Logins and what the team does appear here at once.</Empty>}
    </Card>
  );
}
const SHOWN = 4;
/** Jo kaam team ka intezar kar raha hai. Neeche: is waqt kitne log hain. */
function Needs({ list, all }: { list: Need[]; all: number }) {
  const { data: { online, here, server } } = useDesk();
  const rest = all - list.slice(0, SHOWN).reduce((t, x) => t + x.n, 0);
  const on = [here.length > 1 && `${here.length} of the team are in the portal`, !!server?.calls?.now && `${count(server.calls.now, 'call')} going on`].filter(Boolean).join(', ');
  return (
    <Card className="flush needs" title={<>Needs you{all > 0 && <small id="needs-count">{number(all)}</small>}</>}>
      {list.length ? <ul id="needs">{list.slice(0, SHOWN).map((x) => <li key={x.key}><a href={x.href}><i className={`dot ${x.tone === 'bad' ? 'bad' : 'warn'}`} /><span className="who"><strong dir="auto">{x.title}</strong><small dir="auto">{x.note}</small></span>
        {x.ts && <time className="soft" dateTime={new Date(x.ts).toISOString()} title={timeText(x.ts)}>{shortAgo(x.ts)}</time>}<Icon name="right" /></a></li>)}</ul>
        : <div className="calm"><Icon name="check" /><strong>Nothing needs you</strong><p className="soft">New reports, bugs and security alerts appear here.</p></div>}
      {rest > 0 && <p className="soft rest">and {number(rest)} more, see the numbers in the menu</p>}
      <p className="online"><i className="dot good" /><span className="who"><strong><Count n={online} /> {online === 1 ? 'person' : 'people'} online</strong>{on && <small>{on}</small>}</span></p>
    </Card>
  );
}
const DOT = { good: 'good', bad: 'bad', off: '' };
export const System = ({ signs }: { signs: Sign[] }) => (
  <Card title="System" className="flush"><ul id="health">{signs.map((s) => {
    const inside = <><i className={`dot ${DOT[s.state]}`} /><span>{s.name}</span><b>{s.say}</b></>;
    return <li key={s.name} className={s.state}>{s.href ? <a href={s.href}>{inside}</a> : <div>{inside}</div>}</li>;
  })}</ul></Card>
);
const browserIcon = (name: string) => <Icon name={/Android|iOS|app/.test(name) ? 'phone' : name === 'Other' || name.startsWith('Unknown') ? 'info' : 'screen'} />;
/** Do hisse, aik patti: phone aur computer, ya seedhi aur relay wali calls. part: pehle ka. */
export function Halves({ part, names: [one, two] }: { part: number; names: [string, string] }) {
  const first = Math.round(part * 100);
  return <div className="phones"><p><span>{one} <b>{first}%</b></span><span>{two} <b>{100 - first}%</b></span></p><div aria-hidden="true"><i style={{ flexGrow: first }} /><i style={{ flexGrow: 100 - first }} /></div></div>;
}
/** Busy hours: Overview par bhi, Messages and media par bhi. */
export function Busy({ insights, save }: { insights: Insights | null; save(b: Exclude<Block, TilesBlock>): void }) {
  const heat = insights && heatOf(insights);
  return <section className="card flush">{heat ? <Frame id="hours" block={heat.block} say={heat.say} save={save}><Heat block={heat.block} /></Frame> : <Waiting rows={5} />}</section>;
}

export function Overview() {
  const { data, me } = useDesk();
  const signs = signsOf(data, useAbout());
  const { got: insights } = useData<Insights>('admin-insights');
  const [range, setRange] = useRange();
  const [kept, setOn] = useKept<Shown>('metric', 'active');
  const on = Object.hasOwn(ICON, kept) ? kept : 'active'; // pehle yahan "space" bhi tha
  const { save, dialog } = useSaving();
  const [report, setReport] = useState(false);
  const all = measure(data, range);
  const m = all[on];
  const [logins, browsers, places, phones] = insights ? [loginGraph(insights, data, range), browsersOf(insights), placesOf(insights), phonesOf(insights)] : [null, null, null, null];
  const { server } = data;
  const needs = needsOf(data, signs, me, nameOf);
  // Reports nayi 100 hi aati hain: ginti poori likhni hai.
  const todo = needs.reduce((t, x) => t + x.n, 0) + Math.max(0, data.waiting - data.reports.length);
  const counted = countedIn(data, range);
  const started = counted.days[0]?.day ?? counted.today;
  const callsFrom = data.callDays[0]?.day ?? data.today;
  const since = range === 'day' && on !== 'calls' ? 'Counting by the hour is new. The empty hours fill up by themselves.' : `Counting started on ${new Date(`${on === 'calls' ? callsFrom : started}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
  return (
    <>
      <div className="hello"><p>{greeting(new Date().getHours())}, <span dir="auto">{nameOf(me).trim().split(/\s+/)[0]}</span>. {todo ? `${count(todo, 'thing')} ${todo === 1 ? 'needs' : 'need'} you.` : 'Nothing needs you right now.'}</p>
        <Tabs id="range" label="Period" value={range} onChange={setRange} options={PERIODS} />
        <Button id="report" icon="save" onClick={() => setReport(true)}>Export</Button></div>
      <div className="metrics" role="group" aria-label="Number to show">{(Object.keys(ICON) as Shown[]).map((id, i) => (
        <button key={id} type="button" data-metric={id} aria-pressed={id === on} onClick={() => setOn(id)} style={{ '--i': i } as CSSProperties}>
          <span className="metric-name"><Icon name={ICON[id]} />{all[id].name}<Change by={all[id].by} /></span>
          <strong><Count n={all[id].n} format={all[id].big} /></strong><small>{all[id].small}</small>
          <Spark values={all[id].block.series[0]!.values.slice(0, -1)} />
        </button>))}</div>
      <div className="split">
        <section className="card flush main-chart">
          <Frame id="chart" block={m.block} say={m.say} save={save} side={m.block.series.length > 1 && <Legend items={m.block.series.map((s) => [s.look, s.name])} />}><Graph key={`${on} ${range}`} block={m.block} /></Frame>
          {on !== 'joined' && m.block.slots[0]!.from < (on === 'calls' ? callsFrom : started) && <p className="soft foot">{since}</p>}
        </section>
        <Needs list={needs} all={todo} />
      </div>
      <div className={`trio${server ? '' : ' pair'}`}>
        {server && <Now />}
        <System signs={signs.filter((s) => s.name !== 'Reports')} />
        <Busy insights={insights} save={save} />
      </div>
      {server && <div className="trio">
        <section className="card flush">{logins ? <Frame id="logins" block={logins.block} say={logins.say} save={save} side={<Legend items={logins.block.series.map((s) => [s.look, s.name])} />}><Graph key={range} block={logins.block} /></Frame> : <Waiting rows={5} />}</section>
        <section className="card flush">{browsers ? <Frame id="browsers" block={browsers} save={save}>{phones !== null && <Halves part={phones} names={['Phone', 'Computer']} />}<Ranks block={browsers} icon={browserIcon} /></Frame> : <Waiting rows={4} />}</section>
        <section className="card flush">{places ? <Frame id="places" block={places} save={save}><Ranks block={places} icon={() => <Icon name="globe" />} /></Frame> : <Waiting rows={4} />}</section>
      </div>}
      <p className="soft foot">These are counts only. Messages, contacts, groups and who called whom are encrypted or private, and are never shown here.</p>
      {dialog}
      {report && <ReportDialog insights={insights} range={range} close={() => setReport(false)} />}
    </>
  );
}
