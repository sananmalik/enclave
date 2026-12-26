import { useState } from 'react';
import { agoText, timeText } from './facts';
import { api } from './server';
import { Button, Card, Icon, useDesk } from './ui';

const MOST = 240;
const LASTS: [string, number | null][] = [['1 hour', 1], ['8 hours', 8], ['1 day', 24], ['3 days', 72], ['7 days', 168], ['Until I remove it', null]];
const Strip = ({ text }: { text: string }) => <div className="strip"><span className="strip-icon"><Icon name="announce" /></span><span dir="auto">{text}</span><Icon name="close" /></div>;
export function Announce() {
  const { data, run, ask } = useDesk();
  const now = data.server!.announcement;
  const [text, setText] = useState('');
  const [lasts, setLasts] = useState(2);
  const words = text.replace(/\s+/g, ' ').trim();
  const publish = async () => {
    if (!await ask({ title: 'Publish this announcement?', text: `Everyone on this server will see it above their chats.${now ? ' It replaces the current one.' : ''}`, yes: 'Publish' })) return;
    await run(async () => { await api('announce', { text: words, hours: LASTS[lasts]![1] }); setText(''); return 'The announcement is published.'; });
  };
  return (
    <div className="two uneven">
      <Card title="Write an announcement" note="It appears above everyone's chats until they close it or its time ends.">
        <label className="field">Text<textarea id="announce-text" rows={4} maxLength={MOST} placeholder="The server will be offline tonight from 10 to 11 pm." dir="auto" value={text} onChange={(e) => setText(e.target.value)} /><small>{text.length} of {MOST}</small></label>
        <label className="field">Show it for<select id="announce-lasts" value={lasts} onChange={(e) => setLasts(Number(e.target.value))}>{LASTS.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select></label>
        {words && <div className="preview"><small>Preview</small><Strip text={words} /></div>}
        <Button id="publish" kind="main" disabled={!words} onClick={() => void publish()}>Publish</Button>
        <p className="soft foot">Announcements are not encrypted. Do not write anything private.</p>
      </Card>
      <Card title="Showing now">{now ? <div id="showing"><Strip text={now.text} /><p className="soft">Published {agoText(now.ts)}. {now.until ? `Ends ${timeText(now.until)}.` : 'Stays until you remove it.'}</p>
        <Button id="announce-end" kind="danger" icon="bin" onClick={() => void run(async () => { await api('announce', { text: '', hours: null }); return 'The announcement is removed.'; })}>Remove</Button></div> : <p className="soft">No announcement.</p>}</Card>
    </div>
  );
}
