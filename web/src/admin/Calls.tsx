// Calls ki sirf ginti: kitni, kitni uthayi gayin, kitni lambi, aur relay kitna laga. Kis ne kis ko ki, yeh server likhta hi nahi.
import { Change, Count, Frame, Graph, Legend, Ranks } from './Chart';
import { count, lengthText, number, partText, RANGES } from './facts';
import { callRange, callsOf } from './numbers';
import { Halves, PERIODS, useRange, useSaving } from './Overview';
import { Card, Icon, Meter, Tabs, useDesk } from './ui';

const LONGER = PERIODS.filter((p): p is [ReturnType<typeof callRange>, string] => p[0] !== 'day');
const gb = (n: number) => `${number(Math.round(n / 1e8) / 10)} GB`;
export function Calls() {
  const { data } = useDesk();
  const [kept, setRange] = useRange();
  const range = callRange(kept);
  const { save, dialog } = useSaving();
  const c = callsOf(data, range);
  const relay = data.server?.calls;
  return (
    <>
      <div className="hello"><p>Everything here is a count for each day. Who called whom, and at what time, is never written down.</p><Tabs id="range" label="Period" value={range} onChange={setRange} options={LONGER} /></div>
      <ul className="tiles four" id="call-numbers">
        <li><span className="metric-name"><Icon name="calls" />Calls<Change by={c.by} /></span><strong><Count n={c.all} /></strong><small>{c.kinds.group.all ? `${number(c.kinds.group.all)} of them in groups` : `in the last ${RANGES[range]}`}</small></li>
        <li><span className="metric-name"><Icon name="check" />Answered</span><strong>{c.all ? partText(c.answered, c.all) : '–'}</strong><small>{c.all ? `${number(c.answered)} of ${count(c.all, 'call')}` : 'no calls yet'}</small></li>
        <li><span className="metric-name"><Icon name="activity" />Average length</span><strong>{c.usual === null ? '–' : lengthText(c.usual)}</strong><small>{c.usual === null ? 'no answered calls yet' : `${lengthText(c.seconds)} together`}</small></li>
        <li><span className="metric-name"><Icon name="globe" />Through the relay</span><strong>{c.known ? partText(c.relayed, c.known) : '–'}</strong><small>{c.known ? `${number(c.relayed)} of ${count(c.known, 'call')}` : 'not known yet'}</small></li>
      </ul>
      <div className="halves">
        <section className="card flush"><Frame id="calls-graph" block={c.block} say={c.say} save={save} side={<Legend items={c.block.series.map((s) => [s.look, s.name])} />}><Graph key={range} block={c.block} /></Frame></section>
        <section className="card flush"><Frame id="length-graph" block={c.lengths} say={c.sayLength} save={save}><Graph key={range} block={c.lengths} /></Frame></section>
      </div>
      <div className="trio">
        <section className="card flush"><Frame id="call-ends" block={c.ended} save={save}><Ranks block={c.ended} /></Frame></section>
        <Card title="Two people and groups" note={`Last ${RANGES[range]}`}>{([['Between two people', c.kinds.two], ['In a group', c.kinds.group]] as const).map(([name, k]) => <div key={name} className="line"><span className="who"><span>{name}</span><small>{k.answered ? `${lengthText(k.seconds / k.answered)} on average` : 'nobody talked'}</small></span><b>{count(k.all, 'call')}</b></div>)}</Card>
        <Card title="Relay" note="For networks that do not allow a direct call" side={relay && <a href="#server">Server</a>}>
          {c.known ? <Halves part={1 - c.relayed / c.known} names={['Direct', 'Relay']} /> : relay?.on !== false && <p className="soft">The app tells the server at the end of a call which way it went. Nothing has come in yet.</p>}
          {relay && (relay.on ? <div className="space"><span>Used in the last 31 days</span><b>{gb(relay.used)} <small>of {gb(relay.most)}</small></b><Meter part={relay.most ? relay.used / relay.most : 1} label="Relay used" /></div> : <p className="soft">This server has no relay, so every call connects directly or not at all.</p>)}
          {c.known > 0 && c.known < c.answered && <p className="soft foot">Known for {number(c.known)} of {count(c.answered, 'answered call')}. Older versions of the app do not tell it.</p>}
        </Card>
      </div>
      <p className="soft foot">A call counts on the day it ends. In a group the time counts while two or more people are in it. The counts are kept for 400 days.</p>
      {dialog}
    </>
  );
}
