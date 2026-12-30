import { useEffect, useState, type CSSProperties } from 'react';
import type { About } from '../types';
import { count, dateText, DAY, GB, number, sizeText, spanText, timeText } from './facts';
import { api, type Data } from './server';
import { Button, Card, Icon, Meter, useDesk } from './ui';

let known: About | null = null; // safha badalne par dobara khaali na dikhe
export function useAbout() {
  const [about, setAbout] = useState(known);
  useEffect(() => { let on = true; api<About>('about').then((a) => { known = a; if (on) setAbout(a); }, () => {}); return () => { on = false; }; }, []);
  return about;
}
/** Cloudflare 1 GB ko 1000 MB ginta hai. */
const gb = (n: number) => `${number(Math.round(n / 1e8) / 10)} GB`;
export const Used = ({ name, n, most }: { name: string; n: number; most: number }) => (most
  ? <div className="space"><span>{name}</span><b>{number(n)} <small>of {number(most)}</small></b><Meter part={n / most} label={`Emails used: ${name}`} /></div>
  : <div className="line"><span>{name}</span><b>{number(n)}</b></div>);
/** Files aur messages: dono ki apni apni had. */
export const Space = ({ data: { files, text, most, free } }: { data: Data }) => <>{([['Files', files], ['Messages', text]] as const).map(([name, n]) => <div key={name} className="space"><span>{name}</span><b>{sizeText(n)} <small>of {sizeText(most)}</small></b><Meter part={n / most} label={`${name} used`} /></div>)}
  {free !== null && <div className="line"><span>Free on the disk</span><b className={free < GB ? 'bad' : ''}>{sizeText(free)}</b></div>}</>;
export function ServerPage() {
  const { data, run } = useDesk();
  const { backup, backupDays, backingUp, backupFailed, started, node, mail, calls } = data.server!;
  const about = useAbout();
  const wrong = !backingUp && (backupFailed || (backup !== null && backup < Date.now() - 2 * DAY));
  const newer = about?.update ? about.releases[0] : undefined;
  const facts: [string, string][] = [['Running for', spanText(Date.now() - started)], ['Started', timeText(started)], ['Memory in use', sizeText(data.memory ?? 0)], ['Node.js', node]];
  return (
    <div className="trio">
      <Card title="Backups" note={backup === null ? undefined : `A full copy every day. The last ${count(backupDays, 'day')} ${backupDays === 1 ? 'is' : 'are'} kept.`}>
        {backup === null ? <p className="soft">Backups are turned off. Set BACKUP_PATH on the server to turn them on.</p> : <>
          <p id="last-backup" className={`big-line${wrong ? ' bad' : ''}`}>{!backingUp && <Icon name={wrong ? 'warn' : backup ? 'check' : 'activity'} />}{backingUp ? 'Making a backup…' : backup ? timeText(backup) : 'No backup yet'}</p>
          {backupFailed && !backingUp && <p className="bad">The last try did not finish. The reason is in the <a href="#log">server log</a>.</p>}
          {backingUp && <span className="meter busy"><i style={{ '--part': '30%' } as CSSProperties} /></span>}
          <Button id="backup-now" icon="disk" disabled={backingUp} onClick={() => void run(async () => { await api('backup-now', {}); return 'The backup has started.'; })}>Back up now</Button>
          <p className="soft foot">A second backup on the same day replaces the first.</p></>}
      </Card>
      <Card title="Space"><Space data={data} /></Card>
      <Card title="Version"><p className="big-line">{data.version}</p>
        {newer ? <p id="newer">Version {newer.version} came out on {dateText(newer.date)}. <a href={`${about!.repo}/releases`} target="_blank" rel="noopener noreferrer">See what changed</a></p> : <p className="soft">{!about ? 'Checking for a newer version…' : about.update === false ? 'This is the latest version.' : about.checking ? 'Could not check for a newer version.' : 'Checking for newer versions is turned off.'}</p>}
      </Card>
      <Card title="Email" note={mail ? 'Codes for new accounts and forgotten passwords. The last 20 of a day are kept for forgotten passwords.' : undefined}>
        {!mail ? <p className="soft">Email is turned off. Set RESEND_API_KEY and MAIL_FROM on the server to turn it on. Until then nobody can reset a password.</p> : <>
          {mail.failed && <p id="mail-failed" className="big-line bad"><Icon name="warn" />The last email was not sent</p>}
          {mail.failed && <p className="bad">Resend said {mail.failed.why}, {timeText(mail.failed.at)}. Check the key, the domain and the limits on resend.com.</p>}
          <Used name="Today" n={mail.today} most={mail.daily} /><Used name="This month" n={mail.month} most={mail.monthly} />
          <p className="soft foot"><a href="#emails">See every email</a></p></>}
      </Card>
      {calls && <Card title="Calls" note={calls.on ? 'Most calls connect directly and use none of this. When two networks do not allow that, the locked sound goes through Cloudflare.' : undefined}>
        {!calls.on ? <p className="soft">Calls connect directly. On some networks that is not possible, and those calls do not connect. Set TURN_KEY_ID and TURN_KEY_TOKEN on the server to add Cloudflare's relay.</p> : <>
          {calls.used >= calls.most && <p id="relay-full" className="big-line bad"><Icon name="warn" />The relay is paused</p>}
          {calls.used >= calls.most && <p className="bad">The limit is reached, so nothing more is spent. Direct calls still work.</p>}
          {calls.failed && <p id="relay-failed" className="bad">Cloudflare said {calls.failed.why}, {timeText(calls.failed.at)}. Check the key on the server.</p>}
          <div className="space"><span>Relay, last 31 days</span><b>{gb(calls.used)} <small>of {gb(calls.most)}</small></b><Meter part={calls.most ? calls.used / calls.most : 1} label="Relay used" /></div>
          <p className="soft foot">{calls.measured && calls.checked ? `Measured by Cloudflare, ${timeText(calls.checked)}, plus the calls since then.` : 'A cautious estimate that counts every call as if it used the relay.'}</p></>}
        <div className="line"><span>Calls right now</span><b id="calls-now">{number(calls.now)}</b></div>
      </Card>}
      <Card title="Running"><dl id="running" className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card>
    </div>
  );
}
