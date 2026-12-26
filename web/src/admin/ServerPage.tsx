import { useEffect, useState, type CSSProperties } from 'react';
import type { About } from '../types';
import { count, dateText, DAY, GB, sizeText, spanText, timeText } from './facts';
import { api } from './server';
import { Button, Card, Icon, Meter, useDesk } from './ui';

let known: About | null = null; // safha badalne par dobara khaali na dikhe
export function useAbout() {
  const [about, setAbout] = useState(known);
  useEffect(() => { let on = true; api<About>('about').then((a) => { known = a; if (on) setAbout(a); }, () => {}); return () => { on = false; }; }, []);
  return about;
}
export function ServerPage() {
  const { data, run } = useDesk();
  const { backup, backupDays, backingUp, backupFailed, started, memory, node } = data.server!;
  const about = useAbout();
  const wrong = !backingUp && (backupFailed || (backup !== null && backup < Date.now() - 2 * DAY));
  const low = data.free !== null && data.free < GB;
  const bar = (name: string, n: number) => <div className="space"><span>{name}</span><b>{sizeText(n)} <small>of {sizeText(data.most)}</small></b><Meter part={n / data.most} label={`${name} used`} /></div>;
  const newer = about?.update ? about.releases[0] : undefined;
  const facts: [string, string][] = [['Running for', spanText(Date.now() - started)], ['Started', timeText(started)], ['Memory in use', sizeText(memory)], ['Node.js', node]];
  return (
    <div className="two">
      <Card title="Backups" note={backup === null ? undefined : `A full copy every day. The last ${count(backupDays, 'day')} ${backupDays === 1 ? 'is' : 'are'} kept.`}>
        {backup === null ? <p className="soft">Backups are turned off. Set BACKUP_PATH on the server to turn them on.</p> : <>
          <p id="last-backup" className={`big-line${wrong ? ' bad' : ''}`}>{!backingUp && <Icon name={wrong ? 'warn' : backup ? 'check' : 'activity'} />}{backingUp ? 'Making a backup…' : backup ? timeText(backup) : 'No backup yet'}</p>
          {backupFailed && !backingUp && <p className="bad">The last try did not finish. The reason is in the server's log.</p>}
          {backingUp && <span className="meter busy"><i style={{ '--part': '30%' } as CSSProperties} /></span>}
          <Button id="backup-now" icon="disk" disabled={backingUp} onClick={() => void run(async () => { await api('backup-now', {}); return 'The backup has started.'; })}>Back up now</Button>
          <p className="soft foot">A second backup on the same day replaces the first.</p></>}
      </Card>
      <Card title="Space">{bar('Files', data.files)}{bar('Messages', data.text)}{data.free !== null && <div className="line"><span>Free on the disk</span><b className={low ? 'bad' : ''}>{sizeText(data.free)}</b></div>}</Card>
      <Card title="Version"><p className="big-line">{data.version}</p>
        {newer ? <p id="newer">Version {newer.version} came out on {dateText(newer.date)}. <a href={`${about!.repo}/releases`} target="_blank" rel="noopener noreferrer">See what changed</a></p> : <p className="soft">{!about ? 'Checking for a newer version…' : about.update === false ? 'This is the latest version.' : about.checking ? 'Could not check for a newer version.' : 'Checking for newer versions is turned off.'}</p>}
      </Card>
      <Card title="Running"><dl id="running" className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card>
    </div>
  );
}
