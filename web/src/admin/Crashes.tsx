// Tooti hui app ki khabrein. Kis ne bhejin, yeh server bhi nahi rakhta.
import { useDeeds } from './deeds';
import { count, timeText } from './facts';
import type { Crash } from './server';
import { useData } from './store';
import { Facts, Split } from './Split';
import { Nothing } from './table';
import { Button, Card, State, useDesk } from './ui';

const stateOf = (c: Crash): ['good' | 'warn' | 'bad', string] => (c.fixed ? ['good', 'Fixed'] : c.back ? ['bad', 'Came back after it was fixed'] : ['warn', 'New']);
export function Crashes() {
  const { data } = useDesk();
  const deeds = useDeeds();
  const { got, old } = useData<{ rows: Crash[] }>('admin-crashes');
  if (!got?.rows.length) return <Card><Nothing got={got && { ...got, total: 0, size: 1 }} icon="check" asked={false}>When the app stops working for someone and they press Send report, the error appears here.</Nothing></Card>;
  return (
    <>
      <Split id="crashes" label="Crashes" rows={got.rows} old={old} head={<strong>{data.bugs?.crashes ? count(data.bugs.crashes, 'open crash', 'open crashes') : 'Nothing open'}</strong>}
        entry={(c) => { const [tone, say] = stateOf(c); return { title: count(c.n, 'time'), ts: c.last, text: c.error, mono: true, tone, say }; }}>
        {(c) => <>
          <div className="split-body" data-crash={c.id}>
            <header className="split-who"><div><h2>Happened {count(c.n, 'time')}</h2><p><State tone={stateOf(c)[0]}>{stateOf(c)[1]}</State></p></div></header>
            <code className="error-line">{c.error}</code>
            <Facts list={[['Last time', timeText(c.last)], ['First time', timeText(c.first)], ['Enclave version', c.version]]} />
          </div>
          <div className="acts">{c.fixed ? <Button icon="refresh" onClick={() => void deeds.crashFixed(c.id, false)}>Open again</Button> : <Button kind="main" icon="check" data-crash-fixed onClick={() => void deeds.crashFixed(c.id, true)}>Mark as fixed</Button>}
            <Button icon="bin" kind="danger" className="far" onClick={() => void deeds.crashDelete(c.id)}>Delete</Button></div></>}
      </Split>
      <p className="soft foot">The same error is one entry, however often it happens. Nobody sees who sent it. A crash disappears 90 days after it was fixed or last happened.</p>
    </>
  );
}
