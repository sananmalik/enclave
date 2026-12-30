// Messages aur files ki ginti: kitne, kab, aur kitni jagah. Kis ne kya bheja, yeh server bhi nahi jaanta.
import { Frame, Graph, Legend } from './Chart';
import { sizeText } from './facts';
import { measure } from './numbers';
import { Busy, PERIODS, useRange, useSaving } from './Overview';
import type { Insights } from './server';
import { Space } from './ServerPage';
import { useData } from './store';
import { Card, Empty, Meter, Person, Tabs, useDesk } from './ui';

export function Media() {
  const { data } = useDesk();
  const { got: insights } = useData<Insights>('admin-insights');
  const [range, setRange] = useRange();
  const { save, dialog } = useSaving();
  const { messages, space } = measure(data, range);
  const { heaviest } = data;
  return (
    <>
      <div className="hello"><p>Everything here is a count. Messages and files are encrypted, and nobody can open them here.</p><Tabs id="range" label="Period" value={range} onChange={setRange} options={PERIODS} /></div>
      <div className="halves">{[messages, space].map((m) => <section key={m.name} className="card flush"><Frame id={m === space ? 'space-graph' : 'messages-graph'} block={m.block} say={m.say} save={save} side={m.block.series.length > 1 && <Legend items={m.block.series.map((s) => [s.look, s.name])} />}><Graph key={range} block={m.block} /></Frame></section>)}</div>
      <div className="trio">
        <Busy insights={insights} save={save} />
        <Card title="Space" note={data.role === 'owner' ? 'The most is set by you' : 'The most is set by the owner'} side={data.role === 'owner' && <a href="#settings">Change</a>}><Space data={data} /></Card>
        <Card title="Most space used" note="Size of the files they sent">{heaviest.length ? <ul className="rows heavy">{heaviest.map((a) => <li key={a.username}><Person username={a.username} open /><span className="weight"><b>{sizeText(a.bytes)}</b><Meter part={a.bytes / heaviest[0]!.bytes} label={`Compared with ${heaviest[0]!.name}`} plain /></span></li>)}</ul> : <Empty icon="disk" title="No files yet" />}</Card>
      </div>
      {dialog}
    </>
  );
}
