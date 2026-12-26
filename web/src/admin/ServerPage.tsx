import { useEffect, useState, type CSSProperties } from 'react';
import type { About } from '../types';
import { count, dateText, DAY, GB, sizeText, timeText } from './facts';
import { api } from './server';
import { Button, Card, Icon, Meter, useDesk } from './ui';

export function ServerPage() {
  const { data, run, ask } = useDesk();
  const { join, invites, backup, backupDays, backingUp, backupFailed } = data.server!;
  const [about, setAbout] = useState<About | null>(null);
  useEffect(() => { let on = true; api<About>('about').then((a) => { if (on) setAbout(a); }, () => {}); return () => { on = false; }; }, []);
  const setJoin = (to: typeof join) => run(async () => { await api('join-mode', { join: to }); return to === 'open' ? 'Anyone can create an account now.' : 'New accounts need an invite link now.'; });
  const cancel = async () => {
    if (await ask({ title: `Cancel ${count(invites, 'invite link')}?`, text: 'Every invite link that has not been used yet stops working at once.', yes: 'Cancel the links' })) await run(async () => { await api('cancel-invites', {}); return 'The unused invite links are cancelled.'; });
  };
  const late = backup !== null && backup < Date.now() - 2 * DAY;
  const low = data.free !== null && data.free < GB;
  const choice = (to: typeof join, title: string, text: string) => <label className="choice"><input type="radio" name="join" value={to} checked={join === to} onChange={() => void setJoin(to)} /><span><strong>{title}</strong><small>{text}</small></span></label>;
  const bar = (name: string, n: number) => <div className="space"><span>{name}</span><b>{sizeText(n)} <small>of {sizeText(data.most)}</small></b><Meter part={n / data.most} label={`${name} used`} /></div>;
  const newer = about?.update ? about.releases[0] : undefined;
  return (
    <div className="two">
      <Card title="Who can create an account">
        <div role="radiogroup" aria-label="Who can create an account">{choice('open', 'Anyone', 'People can sign up on their own.')}{choice('invite', 'Only people with an invite link', 'Admins make the links in the app.')}</div>
        <div className="line"><span>{invites ? `${count(invites, 'invite link')} not used yet` : 'No unused invite links'}</span>{invites > 0 && <Button id="cancel-invites" onClick={() => void cancel()}>Cancel all</Button>}</div>
      </Card>
      <Card title="Backups" note={backup === null ? undefined : `A full copy every day. The last ${count(backupDays, 'day')} ${backupDays === 1 ? 'is' : 'are'} kept.`}>
        {backup === null ? <p className="soft">Backups are turned off. Set BACKUP_PATH on the server to turn them on.</p> : <>
          <p id="last-backup" className={`big-line${(late || backupFailed) && !backingUp ? ' bad' : ''}`}>{!backingUp && <Icon name={late || backupFailed ? 'warn' : backup ? 'check' : 'activity'} />}{backingUp ? 'Making a backup…' : backup ? timeText(backup) : 'No backup yet'}</p>
          {backupFailed && !backingUp && <p className="bad">The last try did not finish. The reason is in the server's log.</p>}
          {backingUp && <span className="meter busy"><i style={{ '--part': '30%' } as CSSProperties} /></span>}
          <Button id="backup-now" icon="disk" disabled={backingUp} onClick={() => void run(async () => { await api('backup-now', {}); return 'The backup has started.'; })}>Back up now</Button>
          <p className="soft foot">A second backup on the same day replaces the first.</p></>}
      </Card>
      <Card title="Space">{bar('Files', data.files)}{bar('Messages', data.text)}{data.free !== null && <div className="line"><span>Free on the disk</span><b className={low ? 'bad' : ''}>{sizeText(data.free)}</b></div>}</Card>
      <Card title="Version"><p className="big-line">{data.version}</p>
        {newer ? <p id="newer">Version {newer.version} came out on {dateText(newer.date)}. <a href={`${about!.repo}/releases`} target="_blank" rel="noopener noreferrer">See what changed</a></p> : <p className="soft">{!about ? 'Checking for a newer version…' : about.update === false ? 'This is the latest version.' : about.checking ? 'Could not check for a newer version.' : 'Checking for newer versions is turned off.'}</p>}
      </Card>
    </div>
  );
}
