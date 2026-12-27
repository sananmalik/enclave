import { useEffect, useMemo, useState } from 'react';
import { Frame, Graph, Legend } from './Chart';
import { number, spanText } from './facts';
import { askText, graphsOf, healthOf, isFull, joined, msText, SPANS, type Live, type Span } from './live';
import { api, Problem } from './server';
import { useKept } from './store';
import { Waiting } from './table';
import { Card, Empty, Icon, Tabs, useDesk, type IconName } from './ui';

const EVERY = 5000;
const SHUT = ['admin_locked', 'signed_out', 'not_admin', 'not_allowed'];
const ICON: Record<string, IconName> = { cpu: 'chip', memory: 'server', requests: 'messages', speed: 'activity', errors: 'warn', open: 'globe' };

/** Har 5 second sirf naye namoone. Tab chhupi ho ya safha band, to server se kuch nahi poochte. */
function useLive() {
  const { trouble } = useDesk();
  const [live, setLive] = useState<Live | null>(null);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    let on = true, asking = false, timer = 0;
    let have: Live | null = null;
    const ask = async () => {
      clearTimeout(timer);
      if (asking || document.hidden) return;
      asking = true;
      try {
        const got = joined(have, await api<Live>(`admin-monitor?since=${have?.points.at(-1)?.[0] ?? 0}`));
        if (!on) return;
        have = got;
        setLive(got);
        setLost(false);
      } catch (e) {
        if (!on) return;
        if (!(e instanceof Problem) || SHUT.includes(e.code)) return trouble(e);
        setLost(true); // server dobara chal raha ho: poochte raho
      } finally { asking = false; }
      timer = window.setTimeout(ask, EVERY);
    };
    void ask();
    const back = () => { if (!document.hidden) void ask(); };
    document.addEventListener('visibilitychange', back);
    return () => { on = false; clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
  }, [trouble]);
  return { live, lost };
}

export function Monitor() {
  const { live, lost } = useLive();
  const [kept, setSpan] = useKept<Span>('monitor', 'ten');
  const span = Object.hasOwn(SPANS, kept) ? kept : 'ten';
  const ready = live?.points.length ? live : null;
  const health = useMemo(() => ready && healthOf(ready), [ready]);
  const graphs = useMemo(() => ready && graphsOf(ready, span), [ready, span]);
  if (!ready || !health || !graphs) return lost ? <Card><Empty icon="warn" title="The server does not answer">This page keeps trying by itself.</Empty></Card> : <Card className="flush"><Waiting /></Card>;
  const { tiles, troubles } = health;
  const state = lost ? 'lost' : troubles.length ? 'bad' : 'good';
  return (
    <>
      <section id="state" className={`state ${state}`} role="status">
        <span className={`mark ${state === 'good' ? '' : 'bad'}`}><Icon name={state === 'good' ? 'check' : 'warn'} /></span>
        <div><h2>{lost ? 'The server does not answer' : troubles.length ? 'Something needs your attention' : 'The server is running well'}</h2>
          {lost ? <p>These are the last numbers it sent. This page keeps trying by itself.</p> : troubles.length ? <ul>{troubles.map((t) => <li key={t.text}>{t.text}{t.href && <> <a href={t.href}>See the server log</a></>}</li>)}</ul>
            : <p>It has been running for {spanText(Date.now() - ready.started)}.</p>}</div>
        <span className={`live${lost ? '' : ' on'}`} title="New numbers every 5 seconds"><i />{lost ? 'Not connected' : 'Live'}</span>
        <Tabs id="span" label="Period" value={span} onChange={setSpan} options={Object.entries(SPANS) as [Span, string][]} />
      </section>
      <ul className="tiles">{tiles.map((t) => <li key={t.id} data-tile={t.id} className={t.bad ? 'bad' : ''}>
        <span className="metric-name"><span className="chip"><Icon name={t.bad ? 'warn' : ICON[t.id]!} /></span>{t.name}</span><strong>{t.value}</strong><small>{t.note}</small>
        {t.part !== undefined && <span className={`meter${t.bad ? ' full' : ''}`} role="meter" aria-label={`${t.name} in use`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t.part * 100)}><Part part={t.part} /></span>}</li>)}</ul>
      <div className="halves steady">{(['cpu', 'speed', 'requests', 'memory'] as const).map((id) => {
        const block = graphs[id];
        return <section key={id} className="card flush"><Frame id={`live-${id}`} block={block} side={block.series.length > 1 && <Legend items={block.series.map((s) => [s.look, s.name])} />}><Graph block={block} /></Frame></section>;
      })}</div>
      <Card className="flush" title="Slowest requests" note={`${isFull(ready) ? 'In the last hour' : 'Since the server started'}. Sending and opening files is not in it, because that depends on the person's own internet.`}>
        {ready.slow.length ? <table id="slowest" className="log-table"><thead><tr><th scope="col">Request</th><th scope="col" className="number">Times</th><th scope="col" className="number">Usually</th><th scope="col" className="number">Slowest</th></tr></thead>
          <tbody>{ready.slow.map((r) => <tr key={r.name}><td>{askText(r.name)}</td><td className="number">{number(r.n)}</td><td className="number">{msText(r.usual)}</td><td className="number">{msText(r.most)}</td></tr>)}</tbody></table> : <Empty icon="activity" title="No requests yet" />}
      </Card>
      <p className="soft foot">These are counts only, never who asked for what. The processor and the memory are of the whole computer, with every other program on it. The response time is measured inside the server: a person's internet adds to it. The last hour is kept in memory, so it starts again when the server restarts.</p>
    </>
  );
}
const Part = ({ part }: { part: number }) => <i style={{ '--part': `${Math.min(100, part * 100)}%` } as React.CSSProperties} />;
