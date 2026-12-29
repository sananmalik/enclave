// Settings > About: yahan kaunsa version chal raha hai, naya hai ya nahi, aur zaroori links.
import { useEffect, useState } from 'react';
import { shortVersion } from '../lib/format';
import { native } from '../lib/local';
import { api, codeOf, errorText } from '../lib/net';
import { useMe } from '../state/store';
import type { About } from '../types';
import { Button, Icon, Logo, Wordmark, type IconName } from '../ui/basics';
import { openReport } from '../state/report';
import { Group, Inside, Opt } from '../ui/Set';

const Out = ({ href, icon, tone, children }: { href: string; icon: IconName; tone: number; children: string }) => (
  <a className="opt" href={href} target="_blank" rel="noopener noreferrer"><Inside icon={icon} tone={tone}>{children}</Inside><Icon name="out" /></a>
);

export function AboutPage() {
  const [about, setAbout] = useState<About | null>(null);
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    api<About>('about').then(setAbout, (e: unknown) => setError(codeOf(e) === 'not_found' ? 'This server does not show its version yet.' : errorText(e)));
  };
  useEffect(load, []);
  return (
    <>
      <div className="about-head">
        <Logo /><Wordmark />
        <p id="app-version">Version {__VERSION__}</p>
        <div className="about-state" role="status">{error ? <>{error} <Button className="link" onClick={load}>Try again</Button></> : about && <State about={about} />}</div>
        <p className="about-words">Private chat for your group. Only the people in a chat can read it.</p>
      </div>
      {about && (
        <Group note={<>Developers can also <a className="link" href={`${about.repo}/issues`} target="_blank" rel="noopener noreferrer">open an issue on GitHub</a>.</>}>
          <Out href={`${about.repo}/blob/main/docs/security.md`} icon="shield" tone={155}>How it protects you</Out>
          <Out href={about.repo} icon="book" tone={300}>Source code</Out>
          <Opt id="about-report" icon="flag" tone={25} onClick={() => openReport()}>Report a problem</Opt>
        </Group>
      )}
    </>
  );
}

function State({ about }: { about: About }) {
  const { role } = useMe();
  const newest = about.releases[0];
  // Android app apni files khud rakhti hai: server naya ho jaye to app purani reh sakti hai
  if (native && about.version !== __VERSION__) return <div className="about-new"><strong>The server is on version {about.version}</strong><span>Ask the person who runs it for the matching app.</span></div>;
  if (about.update && newest) return (
    <div className="about-new">
      <strong>Version {shortVersion(newest.version)} is available</strong>
      <span>{role === 'owner' ? 'Run "sudo bash update.sh" on the server with the new files.' : 'The person who runs this server can install it.'}</span>
    </div>
  );
  if (about.update === false) return <span className="about-good"><Icon name="one" />Up to date</span>;
  return <>{about.checking ? 'Could not check for a newer version' : 'Update checks are off on this server'}</>;
}
