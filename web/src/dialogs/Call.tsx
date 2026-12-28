// Call ka kamra: dost ka kirdaar, us ki awaz ke sath halka phailta ghera, aur neeche teen button. Chhota karo to upar aik patli patti.
// Hilne wali cheezein sirf transform aur opacity hain, aur ghera React ke baghair seedha hilta hai: baat ke dauran kuch dobara nahi banta.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { spokenFor } from '../lib/format';
import { calm, move } from '../lib/motion';
import { answer, hangUp, loudness, nowCall, pickMic, pickSpeaker, shrink, silence, startCall, toggleMute, useCall, type Call, type Gear } from '../state/call';
import { blockedBy, isOwn, peer, personName, tintOf } from '../state/select';
import { useApp } from '../state/store';
import type { Chat } from '../types';
import { Avatar, Button, Icon, IconButton, Trio, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

const SAYS: Partial<Record<Call['stage'], string>> = { calling: 'Calling', ringing: 'Ringing', incoming: 'Voice call', joining: 'Connecting', again: 'Reconnecting' };

/** Har second sirf yeh likhai badalti hai. */
function Clock({ since }: { since: number }) {
  const [, turn] = useState(0);
  useEffect(() => { const t = setInterval(() => turn((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <time>{spokenFor(Math.max(0, Math.floor((Date.now() - since) / 1000)))}</time>;
}
function Status({ call }: { call: Call }) {
  if (call.stage === 'over') return <>{call.note}</>;
  if (call.stage === 'on') return <Clock since={call.since} />;
  return <>{SAYS[call.stage]}{call.stage !== 'incoming' && <Trio />}</>;
}

/** Dost bole to ghera narmi se phailta hai. Second mein aath dafa naap, beech ki harkat CSS transition ki: safha har frame nahi banta, aur khamoshi mein kuch bhi nahi. */
function useVoice(on: boolean) {
  const ring = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ring.current;
    if (!on || !el || calm()) return;
    let now = 0;
    const t = setInterval(() => {
      const next = Math.round(Math.max(loudness(), now * 0.55) * 20) / 20; // jaldi uthe, aahista baithe
      if (next === now) return;
      now = next;
      el.style.transform = `scale(${1 + now * 0.3})`;
    }, 125);
    return () => { clearInterval(t); el.style.transform = ''; };
  }, [on]);
  return ring;
}

const Key = ({ icon, label, onClick, ...rest }: { id: string; icon: IconName; label: string; className?: string; onClick(): void; 'aria-pressed'?: boolean; 'aria-expanded'?: boolean }) => (
  <Button {...rest} className={`call-key ${rest.className ?? ''}`} onClick={onClick}><i><Icon name={icon} /></i><span>{label}</span></Button>
);

function Gears({ done }: { done(): void }) {
  const { mics, speakers, mic, speaker } = useCall();
  const list = (title: string, all: Gear[], now: string, pick: (id: string) => void) => all.length > 1 && (
    <fieldset><legend>{title}</legend>{all.map((g) => <Button key={g.id} role="radio" aria-checked={g.id === now} onClick={() => { pick(g.id); done(); }}><span className="cut">{g.label}</span>{g.id === now && <Icon name="one" />}</Button>)}</fieldset>
  );
  return <div className="call-gears">{list('Speaker', speakers, speaker || (speakers.find((g) => g.id === 'default') ?? speakers[0])?.id || '', pickSpeaker)}{list('Microphone', mics, mic, pickMic)}</div>;
}

function Room({ call }: { call: Call }) {
  const name = useApp((s) => personName(s, call.who));
  const photo = useApp((s) => s.people.get(call.who)?.photo);
  const choices = useCall((s) => s.mics.length > 1 || s.speakers.length > 1);
  const [gears, setGears] = useState(false);
  const { stage } = call;
  const waiting = stage === 'incoming' || stage === 'ringing' || stage === 'calling';
  const voice = useVoice(stage === 'on' && !call.hushed);
  const keys = useRef<HTMLDivElement>(null);
  const set = stage === 'incoming' ? 'in' : 'out';
  const was = useRef(set);
  useLayoutEffect(() => { // Answer dabane par teen button apni jagah narmi se
    if (was.current !== set) move(keys.current, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260 });
    was.current = set;
  }, [set]);
  return (
    <>
      <header className="call-top">
        <IconButton id="call-small" icon="down" label="Keep chatting during the call" title="Keep chatting" disabled={stage === 'over'} onClick={() => shrink(true)} />
        <span><Icon name="lock" />End-to-end encrypted</span>
      </header>
      <div className={`call-face${waiting ? ' waiting' : ''}${stage === 'again' || stage === 'over' ? ' dim' : ''}`}>
        <i ref={voice} /><i />
        <Avatar photo={photo} seed={call.chat} face={call.who} />
        {call.hushed && stage === 'on' && <span className="call-hush"><Icon name="mic-off" /></span>}
      </div>
      <div className="call-who">
        <h2 id="call-name" className="cut" dir="auto">{name}</h2>
        <p id="call-status" role="status"><Status call={call} /></p>
        <p className="call-also">{call.hushed && stage === 'on' ? 'Their microphone is off' : call.tip}</p>
      </div>
      <div ref={keys} className="call-keys">
        {gears && stage !== 'incoming' && stage !== 'over' && <Gears done={() => setGears(false)} />}
        {stage === 'incoming' ? <>
          <Key id="call-decline" className="stop" icon="hang" label="Decline" onClick={hangUp} />
          <Key id="call-answer" className="go" icon="call" label="Answer" onClick={() => void answer()} />
        </> : <>
          <Key id="call-mute" icon={call.muted ? 'mic-off' : 'mic'} label={call.muted ? 'Unmute' : 'Mute'} aria-pressed={call.muted} onClick={toggleMute} />
          {choices && <Key id="call-gear" icon="speaker" label="Sound" aria-expanded={gears} onClick={() => setGears(!gears)} />}
          <Key id="call-end" className="stop" icon="hang" label="End" onClick={hangUp} />
        </>}
      </div>
    </>
  );
}

export function CallRoom() {
  const call = useCall((s) => s.call);
  const locked = useApp((s) => s.locked);
  const last = useRef<Call | null>(null); // jate waqt bhi rang wohi rahe
  if (call) last.current = call;
  const tint = useApp((s) => (last.current ? tintOf(s, last.current.chat) : 0));
  const open = !!call && !call.small && !locked;
  const small = () => (nowCall()?.stage === 'incoming' ? silence() : shrink(true));
  return <Dialog id="call" className={`call k${tint}`} labelledby="call-name" outside={false} open={open} onClose={small} onBack={small}>{call && <Room key={call.id} call={call} />}</Dialog>;
}

/** Chat ke sath sath call: upar patli patti. Dabane par poora kamra. */
export function CallBar() {
  const call = useCall((s) => s.call);
  const on = !!call?.small;
  const name = useApp((s) => (call ? personName(s, call.who) : ''));
  const tint = useApp((s) => (call ? tintOf(s, call.chat) : 0));
  useLayoutEffect(() => {
    const app = document.getElementById('app');
    if (!on || !app) return;
    document.documentElement.dataset.call = '';
    move(app, [{ transform: 'translateY(-50px)' }, { transform: 'none' }], { duration: 260 });
    return () => { delete document.documentElement.dataset.call; move(app, [{ transform: 'translateY(50px)' }, { transform: 'none' }], { duration: 260 }); };
  }, [on]);
  if (!on) return null;
  return (
    <div id="call-bar" className={`call-bar k${tint}`} role="region" aria-label="Call">
      <Button id="call-open" className="call-line" aria-label={`Open the call with ${name}`} onClick={() => shrink(false)}><Icon name="call" /><strong className="cut" dir="auto">{name}</strong><span><Status call={call} /></span></Button>
      {call.stage === 'incoming' ? <Button className="call-dot go" aria-label="Answer" title="Answer" onClick={() => { shrink(false); void answer(); }}><Icon name="call" /></Button>
        : call.stage !== 'over' && <Button className="call-dot" aria-label={call.muted ? 'Unmute' : 'Mute'} title={call.muted ? 'Unmute' : 'Mute'} aria-pressed={call.muted} onClick={toggleMute}><Icon name={call.muted ? 'mic-off' : 'mic'} /></Button>}
      {call.stage !== 'over' && <Button className="call-dot stop" aria-label={call.stage === 'incoming' ? 'Decline' : 'End call'} title={call.stage === 'incoming' ? 'Decline' : 'End call'} onClick={hangUp}><Icon name="hang" /></Button>}
    </div>
  );
}

/** App band (lock) ho: kaun hai yeh nahi batate, magar call rokna mumkin hai. */
export function CallAtLock() {
  const call = useCall((s) => s.call);
  if (!call || call.stage === 'over') return null;
  const coming = call.stage === 'incoming';
  return (
    <div id="call-lock" className="call-lock" role="status">
      <Icon name="call" /><span>{coming ? 'Unlock to answer the call' : <>On a call{call.since > 0 && <>, <Clock since={call.since} /></>}</>}</span>
      <Button className="call-dot stop" aria-label={coming ? 'Decline' : 'End call'} onClick={hangUp}><Icon name="hang" /></Button>
    </div>
  );
}

export function CallButton({ chat }: { chat: Chat }) {
  const can = useApp((s) => chat.kind === 'direct' && !isOwn(chat.id) && !!peer(s, chat)?.friend && !blockedBy(s, chat));
  return can ? <IconButton id="call-start" icon="call" label="Voice call" title="Voice call" onClick={() => void startCall(chat.id)} /> : null;
}
