// Call ka kamra: dono kirdaar apni apni pahari par, beech mein dabbe wala telephone (CallScene.tsx), aur neeche button. Chhota karo to upar aik patli patti.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { minutes, shortName, spokenFor } from '../lib/format';
import { laugh } from '../lib/life';
import { GLIDE, hasMouse, move, onPhone } from '../lib/motion';
import { answer, hangUp, leaveCall, leaveNote, pickMic, pickSpeaker, putDown, sendLaugh, sendNote, shrink, startCall, toggleMute, useCall, type Call, type Gear } from '../state/call';
import { canWrite } from '../state/outbox';
import { finishRecording, pauseRecording, record, resumeRecording, useMeter } from '../state/recorder';
import { stepAside, type Place } from '../state/callplace';
import { openChat } from '../state/open';
import { markRead } from '../state/sync';
import { openReport } from '../state/report';
import { blockedBy, isOwn, peer, personName, tintOf } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import type { Chat } from '../types';
import { Button, Face, Icon, IconButton, Trio, type IconName } from '../ui/basics';
import { CallStage, Strand, type Scene } from '../ui/CallScene';
import { Dialog } from '../ui/Dialog';

const SAYS: Partial<Record<Call['stage'], string>> = { calling: 'Calling', ringing: 'Ringing', incoming: 'is calling you', joining: 'Connecting', again: 'Reconnecting' };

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

const Key = ({ icon, label, className = '', ...rest }: { id: string; icon: IconName; label: string; className?: string; disabled?: boolean; onClick(): void; 'aria-pressed'?: boolean; 'aria-expanded'?: boolean }) => (
  <Button {...rest} className={`call-key ${className}`}><i><Icon name={icon} /></i><span>{label}</span></Button>
);

function Gears({ done }: { done(): void }) {
  const { mics, speakers, mic, speaker } = useCall();
  const list = (title: string, all: Gear[], now: string, pick: (id: string) => void) => all.length > 1 && (
    <fieldset><legend>{title}</legend>{all.map((g) => <Button key={g.id} role="radio" aria-checked={g.id === now} onClick={() => { pick(g.id); done(); }}><span className="cut">{g.label}</span>{g.id === now && <Icon name="one" />}</Button>)}</fieldset>
  );
  return <div className="call-gears">{list('Speaker', speakers, speaker || (speakers.find((g) => g.id === 'default') ?? speakers[0])?.id || '', pickSpeaker)}{list('Microphone', mics, mic, pickMic)}</div>;
}

const sceneOf = (call: Call): Scene => (call.stage === 'over' ? (call.since ? 'over' : 'missed') : call.stage === 'incoming' ? 'incoming' : call.stage === 'again' ? 'weak' : call.stage === 'on' || call.stage === 'joining' ? 'talk' : 'calling');
/** Us chat mein jao. Phone par call upar patti ban jati hai, computer par chat ke upar baith jati hai. Computer par tarteeb ulti: pehle chat aaye, warna beech mein ghar jhalakta hai. */
const toChat = (call: Call) => { if (onPhone()) stepAside(); void openChat(call.chat); if (get().current === call.chat) stepAside(); };
/** Nahi uthayi: awaz ka paigham. Chat neeche khuli ho to wahin ke khane mein, warna isi screen par. */
const say = (strip: boolean) => { if (strip) { leaveCall(); void record(); } else void leaveNote(); };
/** Kis ka internet kamzor hai. Pata na chale to ilzaam kisi par nahi. */
const WEAK = { me: () => 'Your internet is weak', them: (name: string) => `${name}'s internet is weak`, line: () => 'The connection is weak' };
const Weakness = ({ call, name }: { call: Call; name: string }) => (call.weak && (call.stage === 'on' || (call.stage === 'again' && call.weak === 'me')) ? <p className="call-weak"><Icon name="weak" /><span className="cut">{WEAK[call.weak](shortName(name))}</span></p> : null);
/** Dhaaga khud awaz se hilta hai, is liye yahan sirf waqt. */
function NoteTime() {
  const [seconds, paused] = [useMeter((m) => Math.floor(m.seconds)), useMeter((m) => m.paused)];
  return <span className={`call-note${paused ? ' paused' : ''}`}><i className="rec-dot" />{paused && 'Paused, '}<time>{minutes(seconds)}</time></span>;
}
function NoteKeys() {
  const paused = useMeter((m) => m.paused);
  return (
    <div className="call-dock three">
      <Key id="call-note-bin" className="red" icon="bin" label="Discard" onClick={() => void finishRecording(false)} />
      <Key id="call-note-send" className="pent go" icon="send" label="Send" onClick={() => void sendNote()} />
      <Key id="call-note-pause" icon={paused ? 'mic' : 'pause'} label={paused ? 'Continue' : 'Pause'} onClick={paused ? resumeRecording : pauseRecording} />
    </div>
  );
}
/** Abhi nahi: mana karo, aur batao ke kab wapas call karoge. */
const later = (call: Call) => { hangUp(); set({ later: call.chat }); };

function Room({ call, place }: { call: Call; place: Place }) {
  const name = useApp((s) => personName(s, call.who));
  const me = useMe().username;
  const tint = useApp((s) => tintOf(s, call.chat));
  const mine = useApp((s) => tintOf(s, me));
  const choices = useCall((s) => s.mics.length > 1 || s.speakers.length > 1);
  const [gears, setGears] = useState(false);
  const locked = useApp((s) => s.locked);
  const strip = place === 'strip';
  const { stage } = call;
  const over = stage === 'over', coming = stage === 'incoming';
  const noting = useApp((s) => over && !strip && s.recording === call.chat);
  const open = useApp((s) => (over && s.chats.has(call.chat) ? !!canWrite(call.chat) : false));
  useEffect(() => { if (noting && locked) pauseRecording(); }, [noting, locked]);
  const keys = useRef<HTMLDivElement>(null);
  const mode = coming ? 'in' : noting ? 'note' : over ? 'over' : 'on';
  const was = useRef(mode);
  useLayoutEffect(() => { // Answer dabane par naye button apni jagah narmi se
    if (was.current !== mode) move(keys.current, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 280 });
    was.current = mode;
  }, [mode]);
  return (
    <CallStage scene={noting ? 'note' : sceneOf(call)} rough={!!call.weak && stage === 'on'} who={call.who} me={me} tint={tint} mine={mine} muted={call.muted && !coming && !over} live={(strip || place === 'room') && !locked} strip={strip} onAnswer={() => void answer()}>
      <header className="call-top">
        {over ? <IconButton id="call-close" icon="close" label="Close" title="Close" onClick={() => { if (noting) void finishRecording(false); leaveCall(); }} /> : <IconButton id="call-small" icon="down" label="Keep chatting during the call" title="Keep chatting" onClick={putDown} />}
        <span><Icon name="lock" />End-to-end encrypted</span>
      </header>
      <div className="call-who">
        <h2 id="call-name" className="cut" dir="auto">{name}</h2>
        <p id="call-status" role="status">{noting ? <NoteTime /> : <Status call={call} />}</p>
        <div role="status"><Weakness call={call} name={name} /></div>
        {noting && <p className="call-also">Voice note for {shortName(name)}</p>}
        {call.tip && !noting && <p className="call-also">{call.tip}</p>}
        {over && call.broke && !noting && !strip && <Button id="call-report" className="call-report" onClick={() => { leaveCall(); openReport({ place: 'calls' }); }}>Report this</Button>}
      </div>
      {call.hushed && stage === 'on' && <p className="call-tag theirs" role="status"><Icon name="mic-off" /><span className="cut" dir="auto">{shortName(name)}</span> is muted</p>}
      {call.muted && !coming && !over && <p className="call-tag mine"><Icon name="mic-off" />You are muted</p>}
      {coming && <p className="call-pull" aria-hidden="true"><Icon name="down" />Pull down to answer</p>}
      <div ref={keys} className="call-foot">
        {gears && mode === 'on' && !strip && <Gears done={() => setGears(false)} />}
        {noting ? <NoteKeys /> : over ? call.again && <div className={`call-dock ${open ? 'three' : 'two'}`}>
          {open && <Key id="call-voice" icon="voice" label="Voice note" onClick={() => say(strip)} />}
          <Key id="call-again" className="pent go" icon="call" label="Call again" onClick={() => { leaveCall(); void startCall(call.chat); }} />
          {strip ? <Key id="call-leave" icon="close" label="Close" onClick={leaveCall} /> : <Key id="call-write" icon="chats" label="Message" onClick={() => toChat(call)} />}
        </div> : coming ? <div className="call-dock three">
          <Key id="call-later" icon="clock" label="Later" onClick={() => later(call)} />
          <Key id="call-answer" className="pent go nudge" icon="call" label="Answer" onClick={() => void answer()} />
          <Key id="call-decline" className="red" icon="hang" label="Decline" onClick={hangUp} />
        </div> : <div className="call-dock">
          <div><Key id="call-mute" icon={call.muted ? 'mic-off' : 'mic'} label={call.muted ? 'Unmute' : 'Mute'} aria-pressed={call.muted} onClick={toggleMute} />
            {choices && !strip && <Key id="call-gear" icon="speaker" label="Sound" aria-expanded={gears} onClick={() => setGears(!gears)} />}</div>
          <Key id="call-end" className="pent stop" icon="hang" label="End" onClick={hangUp} />
          <div><Key id="call-chat" icon="chats" label="Chat" aria-pressed={strip} onClick={() => (strip ? shrink(false) : toChat(call))} />
            <Key id="call-smile" icon="smile" label="Smile" disabled={stage !== 'on'} onClick={sendLaugh} /></div>
        </div>}
      </div>
    </CallStage>
  );
}

/** Computer par app ke andar, chat ki jagah: menu aur list chalti rehti hai. Phone par, ya kuch aur (tasveer, story) upar khula ho, to poori screen. */
export function CallRoom({ place }: { place: Place }) {
  const call = useCall((s) => s.call);
  const locked = useApp((s) => s.locked);
  const settings = useApp((s) => !!s.settings);
  const last = useRef<Call | null>(null); // jate waqt bhi rang wohi rahe
  if (call) last.current = call;
  const tint = useApp((s) => (last.current ? tintOf(s, last.current.chat) : 0));
  const strip = place === 'strip';
  const open = (strip || place === 'room') && !locked;
  const under = useRef(false); // khulte waqt koi dabba upar tha: us ke hote hue baqi app band hoti hai
  const was = useRef({ open: false, strip: false });
  const fresh = useRef(true); // khirki phone se computer jitni hui: yeh kamra abhi bana hai, koi naya dabba upar nahi aaya
  useEffect(() => { fresh.current = false; }, []);
  const from = useRef<HTMLElement | null>(null);
  if (open && !was.current.open) { under.current = !fresh.current && !onPhone() && !!document.querySelector('dialog:modal'); from.current = document.activeElement as HTMLElement | null; }
  const modal = onPhone() || (under.current && !strip);
  const { who = '', laugh: joke = 0 } = call ?? {};
  useEffect(() => { if (joke && !get().locked) { laugh(who); laugh(get().me!.username); } }, [joke, who]); // dono hanste hain, chhoti patti mein bhi
  useEffect(() => { if (settings && !onPhone()) stepAside(); }, [settings]);
  const full = open && !strip && !modal;
  useLayoutEffect(() => { // chat dhak gayi: likhne ki jagah se keyboard hatao, aur call ke baad wahin wapas
    if (!full) return;
    const el = document.getElementById('call')!;
    const at = from.current;
    if (at && at !== document.body && !at.closest('.chat')) return;
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    return () => { if (hasMouse() && at?.isConnected && at !== document.body && (document.activeElement === document.body || el.contains(document.activeElement))) requestAnimationFrame(() => at.focus({ preventScroll: true })); };
  }, [full]);
  useEffect(() => { if (!full) markRead(); }, [full]);
  useLayoutEffect(() => {
    const el = document.getElementById('call')!;
    const before = was.current;
    was.current = { open, strip };
    if (!open || !before.open || before.strip === strip) return;
    if (strip) { // parda uthta hai: neeche se messages
      move(el.querySelector<HTMLElement>('.call-stage'), [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      move(document.querySelector<HTMLElement>('.app > .chat'), [{ transform: 'translateY(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320 });
    } else move(el, [{ clipPath: `inset(0 0 calc(100% - ${STRIP}px) 0 round 28px)` }, { clipPath: 'inset(0 0 0 0 round 28px)' }], { duration: 340, easing: GLIDE });
  }, [open, strip]);
  return <Dialog id="call" className={`call k${tint}${strip ? ' at-chat' : ''}`} labelledby="call-name" outside={false} modal={modal} open={open} onClose={putDown} onBack={strip ? undefined : putDown}>{call && <Room key={call.id} call={call} place={place} />}</Dialog>;
}
const STRIP = 216; // style.css mein --strip

/** Chat ke sath sath call: upar patli patti. Dabane par poora kamra. */
export function CallBar({ on }: { on: boolean }) {
  const call = useCall((s) => s.call);
  const name = useApp((s) => (call ? personName(s, call.who) : ''));
  const tint = useApp((s) => (call ? tintOf(s, call.chat) : 0));
  const me = useApp((s) => s.me?.username);
  const shown = useApp((s) => !s.locked);
  useLayoutEffect(() => {
    const app = document.getElementById('app');
    if (!on || !app) return;
    document.documentElement.dataset.call = '';
    move(app, [{ transform: 'translateY(-50px)' }, { transform: 'none' }], { duration: 260 });
    return () => { delete document.documentElement.dataset.call; move(app, [{ transform: 'translateY(50px)' }, { transform: 'none' }], { duration: 260 }); };
  }, [on]);
  if (!on || !me || !call) return null;
  return (
    <div id="call-bar" className={`call-bar k${tint}`} role="region" aria-label="Call">
      <Button id="call-open" className="call-line" aria-label={`Open the call with ${name}`} onClick={() => shrink(false)}><span className={`call-pair${call.muted ? ' muted' : ''}`}><Face username={me} className="" /><Strand live={shown} /><Face username={call.who} className="" asleep={call.stage === 'calling' || call.stage === 'ringing'} /></span><strong className="cut" dir="auto">{name}</strong>{call.weak && call.stage === 'on' && <i className="call-weak-dot" role="img" aria-label={WEAK[call.weak](shortName(name))} title={WEAK[call.weak](shortName(name))}><Icon name="weak" /></i>}<span><Status call={call} /></span></Button>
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
