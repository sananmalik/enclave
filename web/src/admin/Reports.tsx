import { useDeeds } from './deeds';
import { agoText, canTouch, RANK } from './facts';
import { Button, Card, Empty, Icon, Person, Status, useDesk } from './ui';

export function Reports() {
  const { data, me } = useDesk();
  const deeds = useDeeds();
  if (!data.reports.length) return <Card><Empty icon="reports" title="There are no reports">When someone reports a person in the app, it appears here.</Empty></Card>;
  return <div id="reports" className="reports">{data.reports.map((r) => {
    const a = data.accounts.find((x) => x.username === r.username);
    const may = a && canTouch(data.role, me, a);
    return (
      <Card key={r.id}>
        <div className="report-head" data-report={r.id}><Person username={r.username} open />{a?.suspended && <Status suspended until={a.until} />}<span className="soft">Reported by <b>{r.reporter}</b>, {agoText(r.ts)}</span></div>
        <blockquote dir="auto">{r.reason}</blockquote>
        {r.taken && <p className="taken"><Icon name="eye" /><span>{r.taken === me ? 'You are' : <><b dir="auto">{data.accounts.find((x) => x.username === r.taken)?.name ?? r.taken}</b> is</>} looking at this</span></p>}
        <div className="acts">{r.taken === me ? <Button icon="close" data-take onClick={() => void deeds.take(r.id, false)}>Leave it</Button> : <Button icon="eye" data-take onClick={() => void deeds.take(r.id, true)}>{r.taken ? 'Take over' : 'I am on it'}</Button>}<Button icon="check" onClick={() => void deeds.dismiss(r.id)}>Dismiss</Button>
          {may && !a.suspended && <Button icon="stop" onClick={() => void deeds.suspend([r.username])}>Suspend</Button>}
          {may && RANK[data.role] >= RANK.admin && <Button icon="bin" kind="danger" onClick={() => void deeds.remove(r.username)}>Delete account</Button>}</div>
      </Card>
    );
  })}</div>;
}
