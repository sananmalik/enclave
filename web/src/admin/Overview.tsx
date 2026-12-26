import { useState, type ReactNode } from 'react';
import { Chart } from './Chart';
import { agoText, count, DAY, GB, joinedIn, number, RANGES, sizeText, slotsFor, timeText, valuesFor, type Range } from './facts';
import { Line } from './Activity';
import { Card, Empty, Icon, Meter, Person, Tabs, useDesk, type IconName } from './ui';

const Tile = ({ icon, name, value, note, href, children }: { icon: IconName; name: string; value: ReactNode; note: ReactNode; href?: string; children?: ReactNode }) => {
  const inside = <><span className="tile-name"><Icon name={icon} />{name}</span><strong>{value}</strong>{children}<small>{note}</small></>;
  return href ? <a className="tile" href={href}>{inside}</a> : <div className="tile">{inside}</div>;
};
const sum = (list: (number | null)[]) => list.reduce<number>((n, v) => n + (v ?? 0), 0);

/** Jis par dhyan chahiye. Kuch na ho to patti hi nahi. */
function Attention() {
  const { data: { reports, server, files, text, most, free } } = useDesk();
  const now = Date.now();
  const list: [string, string, string][] = [];
  if (reports.length) list.push([`${count(reports.length, 'report')} to review`, '#reports', 'Review']);
  if (free !== null && free < GB) list.push([`Only ${sizeText(free)} is free on the disk`, '#server', 'See space']);
  if (files > most * 0.9 || text > most * 0.9) list.push(['The space for files or messages is almost full', '#server', 'See space']);
  if (server?.backupFailed) list.push(['The last backup did not finish', '#server', 'See backups']);
  else if (server && server.backup !== null && server.backup < now - 2 * DAY && !server.backingUp) list.push([server.backup ? `The last backup is from ${timeText(server.backup)}` : 'No backup has been made yet', '#server', 'See backups']);
  if (!list.length) return null;
  return <ul className="attention" aria-label="Needs attention">{list.map(([what, href, go]) => <li key={what}><Icon name="warn" /><span>{what}</span>{(href !== '#server' || server) && <a href={href}>{go}</a>}</li>)}</ul>;
}

export function Overview() {
  const { data } = useDesk();
  const { accounts, days, today, server } = data;
  const [range, setRange] = useState<Range>('month');
  const now = Date.now();
  const week = accounts.filter((a) => a.activity === 'week').length;
  const fresh = accounts.filter((a) => (a.joined ?? 0) > now - 7 * DAY).length;
  const last = days.at(-1);
  const used = data.files + data.text;

  const slots = slotsFor(range, today);
  const span = `last ${RANGES[range]}`;
  const each = range === 'quarter' ? ', by week' : range === 'year' ? ', by month' : ', by day';
  const daily = range === 'week' || range === 'month';
  const active = valuesFor(slots, days, 'active', 'average', today);
  const messages = valuesFor(slots, days, 'messages', 'sum', today);
  const space = valuesFor(slots, days, 'space', 'last', today);
  const joined = joinedIn(slots, accounts, today);
  const top = Math.max(0, ...active.map((v) => v ?? 0));
  const newest = [...accounts].filter((a) => a.joined).sort((a, b) => b.joined! - a.joined!).slice(0, 5);
  return (
    <>
      <Attention />
      <div className="tiles">
        <Tile icon="accounts" name="Accounts" value={number(accounts.length)} note={fresh ? `${number(fresh)} new this week` : `Room for ${number(data.maxUsers)}`} href="#accounts" />
        <Tile icon="activity" name="Active this week" value={number(week)} note={`${Math.round((week / accounts.length) * 100)}% of all accounts`} />
        <Tile icon="messages" name="Messages today" value={number(last?.day === today ? last.messages : 0)} note="Only counted, never read" />
        <Tile icon="disk" name="Space used" value={sizeText(used)} note={data.free === null ? 'Files and messages' : `${sizeText(data.free)} free on the disk`} href={server ? '#server' : undefined}><Meter part={Math.max(data.files, data.text) / data.most} label="Space used" /></Tile>
      </div>
      <div className="bar"><Tabs id="range" label="Period" value={range} onChange={(v) => setRange(v)} options={Object.entries(RANGES) as [Range, string][]} />
        {days[0] && <span className="soft">Daily numbers are kept since {new Date(`${days[0].day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>}</div>
      <div className="charts">
        <Chart id="c-active" title="People active" note={`${daily ? 'Each day' : 'Average per day'}, ${span}`} total={`${number(top)} at most`} unit="People" kind="line" slots={slots} values={active} format={number} whole />
        <Chart id="c-messages" title="Messages sent" note={`${span[0]!.toUpperCase()}${span.slice(1)}${each}`} total={number(sum(messages))} unit="Messages" kind="bars" slots={slots} values={messages} format={number} whole />
        <Chart id="c-joined" title="New accounts" note={`${span[0]!.toUpperCase()}${span.slice(1)}${each}`} total={number(sum(joined))} unit="Accounts" kind="bars" slots={slots} values={joined} format={number} whole />
        <Chart id="c-space" title="Space used" note={`Files and messages, ${span}`} total={sizeText(used)} unit="Space" kind="line" slots={slots} values={space} format={sizeText} />
      </div>
      <div className="two">
        <Card title="Newest accounts" side={<a href="#accounts">All accounts</a>}>{newest.length ? <ul className="rows">{newest.map((a) => <li key={a.username}><Person username={a.username} open /><span className="soft">{agoText(a.joined!, now)}</span></li>)}</ul> : <Empty icon="accounts" title="No new accounts" />}</Card>
        {server && <Card title="Latest activity" side={<a href="#activity">Activity log</a>}>{server.log.length ? <ul className="rows">{server.log.slice(0, 5).map((l) => <li key={l.id}><Line line={l} /><span className="soft">{agoText(l.ts, now)}</span></li>)}</ul> : <Empty icon="activity" title="Nothing yet">What you and other admins do here is listed.</Empty>}</Card>}
      </div>
    </>
  );
}
