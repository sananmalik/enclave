// Password bhool gaya: code, phir naya password. Login ke safhe par bhi, aur Settings mein bhi (wahan chabi pehle se khuli hai).
import { useState } from 'react';
import * as crypt from '../lib/crypto';
import { isUsername } from '../lib/format';
import { mine } from '../lib/mine';
import { api, failure } from '../lib/net';
import type { Session } from '../lib/session';
import { Button, Doing, Icon } from './basics';
import { CodeStep } from './Code';
import { MIN, Password, Row } from './fields';
import { useForm } from './form';

interface Proof { ticket: string; username: string; publicKey: string; device: { id: string; share: string } | null }
type Step = { at: 'who' } | { at: 'code'; ticket: string } | { at: 'lost' | 'new'; proof: Proof; key: string | null };

export function Recover({ start = '', open, onDone, onBack }: { start?: string; open?: Session; onDone(who: Session, kept: boolean): Promise<unknown> | void; onBack(): void }) {
  const [who, setWho] = useState(open?.username ?? start);
  const [step, setStep] = useState<Step>({ at: 'who' });
  const name = who.trim().toLowerCase();
  const ask = async () => {
    if (!isUsername(name) && !/^\S+@\S+\.\S+$/.test(name)) throw failure('bad_who');
    return (await api<{ ticket: string }>('forgot', { who: name, devices: mine.ids() })).ticket;
  };
  const first = useForm(async () => { setStep({ at: 'code', ticket: await ask() }); });
  const last = useForm(async ({ password = '' }) => {
    if (step.at !== 'new') return;
    if (password.length < MIN) throw failure('local', `Use a password of at least ${MIN} characters.`);
    const { proof, key } = step;
    const made = key ? null : crypt.createAccount(password);
    const secretKey = key ?? made!.secretKey;
    await api('reset', { ticket: proof.ticket, ...(made ? { ...made.upload, fresh: true } : { ...crypt.rewrap(password, secretKey), publicKey: proof.publicKey }) });
    await onDone({ username: proof.username, secretKey }, !!key);
  });

  if (step.at === 'who') return (
    <form id="recover" noValidate onSubmit={first.onSubmit}>
      <h2>{open ? 'Use your email instead' : 'Forgot your password?'}</h2>
      <p className="hint">{open ? 'We send a code to the email address of your account. Your messages stay as they are.' : 'We send a code to the email address of your account. With it you choose a new password.'}</p>
      {!open && <Row name="who" label="Username or email" autoComplete="username" enterKeyHint="send" maxLength={254} value={who} onChange={(e) => setWho(e.target.value)} autoFocus />}
      {first.error}
      <button className="primary" disabled={first.busy}>{first.busy ? <Doing>Sending</Doing> : 'Send code'}</button>
      <Button className="link" data-back onClick={onBack}><Icon name="back" />{open ? 'I remember it' : 'Back to login'}</Button>
    </form>
  );
  if (step.at === 'code') return (
    <CodeStep title="Enter the code" onBack={() => setStep({ at: 'who' })}
      help={!open && <ul>
        <li>Look in your spam folder, and check that <b dir="auto">{name}</b> is spelled right.</li>
        <li>An older account may have no email address yet. Then no code can come. If you know the password, log in and add your email in Settings, Edit profile.</li>
        <li>Without an email nobody can reset the password, because it is also the key to your messages. The person who runs this server can remove the account so that you can start again.</li>
      </ul>}
      onAgain={async () => setStep({ at: 'code', ticket: await ask() })}
      onCode={async (code) => {
        const proof = await api<Proof>('forgot-code', { ticket: step.ticket, code });
        await crypt.ready;
        const key = open && crypt.publicKeyOf(open.secretKey) === proof.publicKey ? open.secretKey
          : proof.device && mine.open(proof.device.id, proof.device.share, proof.username, proof.publicKey);
        setStep({ at: key ? 'new' : 'lost', proof, key });
      }}>
      {open ? 'A 6-digit code is on its way to your email address.' : <>If <b dir="auto">{name}</b> has an account with an email address, a 6-digit code is on its way there.</>}
    </CodeStep>
  );
  if (step.at === 'lost') return (
    <section id="lost" className="lost" aria-labelledby="lost-title">
      <h2 id="lost-title"><Icon name="lock" />Your old messages cannot be opened here</h2>
      <p>The key to them is on the devices you used before, not on this one. Nothing has changed yet.</p>
      <div className="lost-tip"><b>Still logged in on another phone or computer?</b> Stop here. Open Enclave there, go to Settings, Security, Change password, and choose “I forgot it”. You keep everything.</div>
      <p><b>If you go on without them:</b></p>
      <ul>
        <li>Your account, your name and your contacts stay.</li>
        <li>You start with empty chats. Your contacts keep theirs.</li>
        <li>In your groups, an admin has to let you in again.</li>
        <li>Your contacts see that your security key is new, and check with you.</li>
      </ul>
      <Button className="primary" data-stop onClick={onBack}>Stop, keep my messages</Button>
      <Button className="quiet danger" data-lose onClick={() => setStep({ ...step, at: 'new' })}>Go on without old messages</Button>
    </section>
  );
  return (
    <form id="new-password" noValidate onSubmit={last.onSubmit}>
      <h2>Choose a new password</h2>
      <p className={step.key ? 'hint safe' : 'hint'}>{step.key ? <><Icon name="one" /><span>This is your device: your old messages stay.</span></> : 'You start with empty chats. Your contacts stay.'}</p>
      <input type="text" name="username" autoComplete="username" value={step.proof.username} readOnly hidden />
      <Password fresh focus label={`New password for @${step.proof.username}`} />
      {last.error}
      <button className="primary" disabled={last.busy}>{last.busy ? <Doing>Saving</Doing> : open ? 'Change password' : 'Save and log in'}</button>
    </form>
  );
}
