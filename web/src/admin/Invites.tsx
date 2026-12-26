import { useRef, useState } from 'react';
import { count, dateText, number, spanText } from './facts';
import { api } from './server';
import { Button, Card, Empty, Person, useDesk } from './ui';

/** Kaun account bana sakta hai, aur jo links abhi khule hain. */
export function Invites() {
  const { data, run, ask, me } = useDesk();
  const { join, invites } = data.server!;
  const [made, setMade] = useState<{ link: string; days: number } | null>(null);
  const [copied, setCopied] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const setJoin = (to: typeof join) => run(async () => { await api('join-mode', { join: to }); return to === 'open' ? 'Anyone can create an account now.' : 'New accounts need an invite link now.'; });
  const make = () => run(async () => {
    const { code, days } = await api<{ code: string; days: number }>('invite', {});
    setMade({ link: `${location.origin}/#invite=${code}`, days });
    setCopied('');
  });
  const copy = async () => {
    field.current!.select();
    try { await navigator.clipboard.writeText(made!.link); setCopied('Copied'); } catch { setCopied('Selected. Press Ctrl C.'); }
  };
  const cancel = async () => {
    if (await ask({ title: `Cancel ${count(invites.length, 'invite link')}?`, text: 'Every invite link that has not been used yet stops working at once.', yes: 'Cancel the links' })) await run(async () => { await api('cancel-invites', {}); setMade(null); return 'The unused invite links are cancelled.'; });
  };
  const choice = (to: typeof join, title: string, text: string) => <label className="choice"><input type="radio" name="join" value={to} checked={join === to} onChange={() => void setJoin(to)} /><span><strong>{title}</strong><small>{text}</small></span></label>;
  const now = Date.now();
  return (
    <>
      <div className="two">
        <Card title="Invite someone" note="Each link works for one person. You become contacts when they open it.">
          {made ? <div id="made"><label className="hidden" htmlFor="invite-link">Invite link</label><input id="invite-link" ref={field} readOnly value={made.link} onFocus={(e) => e.target.select()} />
            <div className="acts"><Button id="copy" kind="main" icon={copied === 'Copied' ? 'check' : 'copy'} onClick={() => void copy()}>{copied || 'Copy link'}</Button><Button icon="add" onClick={() => void make()}>Another link</Button></div>
            <p className="soft foot">It works for {count(made.days, 'day')}. It is shown only now, so copy it before you leave this page.</p></div>
            : <Button id="make-invite" kind="main" icon="add" onClick={() => void make()}>Create invite link</Button>}
        </Card>
        <Card title="Who can create an account">
          <div role="radiogroup" aria-label="Who can create an account">{choice('open', 'Anyone', 'People can sign up on their own.')}{choice('invite', 'Only people with an invite link', 'Admins make the links, here or in the app.')}</div>
        </Card>
      </div>
      <Card className="flush" title="Links that were not used yet" side={invites.length > 1 && <Button id="cancel-invites" kind="danger" onClick={() => void cancel()}>Cancel all {number(invites.length)}</Button>}>
        {invites.length ? <table id="invites"><thead><tr><th scope="col">Made by</th><th scope="col">Works until</th><th scope="col">Time left</th><th><span className="hidden">Cancel</span></th></tr></thead>
          <tbody>{invites.slice(0, 100).map((i) => <tr key={i.id} data-invite={i.id}><td>{i.by ? <Person username={i.by} open={i.by !== me} /> : 'The server'}</td><td>{dateText(i.expires)}</td><td className="soft">{spanText(i.expires - now)}</td>
            <td><Button icon="close" aria-label={`Cancel the link made by ${i.by ?? 'the server'}`} onClick={() => void run(async () => { await api('cancel-invite', { id: i.id }); return 'The invite link is cancelled.'; })}>Cancel</Button></td></tr>)}</tbody></table>
          : <Empty icon="invite" title="No unused invite links">New links appear here until someone uses them.</Empty>}
      </Card>
      {invites.length > 100 && <p className="soft foot">The newest 100 of {number(invites.length)} links are shown.</p>}
    </>
  );
}
