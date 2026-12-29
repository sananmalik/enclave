// Group call ka kamra. Jagah (poora hissa, chat ke upar patti, phone par poori screen) do logon wali call jaisi: Call.tsx.
import { useLayoutEffect, useRef, useState } from 'react';
import { shortName } from '../lib/format';
import { move } from '../lib/motion';
import { someNames } from '../lib/talks';
import { answer, hangUp, putDown, sendLaugh, shrink, silence, toggleMute, useCall, type Call, type Mate } from '../state/call';
import type { Place } from '../state/callplace';
import { MOST, ringMate } from '../state/room';
import { titleOf } from '../state/select';
import { useApp, useMe } from '../state/store';
import { Button, Face, Icon, IconButton, Trio } from '../ui/basics';
import { CircleStage } from '../ui/CircleScene';
import { Clock, Gears, Key, toChat } from './callparts';

const talks = (m: Mate) => m.stage === 'on' || m.stage === 'again';
export function GroupStatus({ call, folk }: { call: Call; folk: readonly Mate[] }) {
  const by = useApp((s) => shortName(s.people.get(call.who)?.name ?? call.who));
  const names = useApp((s) => someNames(folk.map((m) => shortName(s.people.get(m.who)?.name ?? m.who))));
  if (call.stage === 'over') return <>{call.note}</>;
  if (call.stage === 'incoming') return <>{folk.length > 1 ? `${names} are talking` : `${by} is calling the group`}</>;
  if (call.stage === 'joining') return <>Joining<Trio /></>;
  const n = folk.filter(talks).length;
  if (n) return <><Clock since={call.since} /><span>{n + 1} people</span></>;
  if (folk.some((m) => m.stage === 'ringing')) return <>Ringing<Trio /></>;
  return folk.some((m) => m.stage === 'joining') ? <>Connecting<Trio /></> : <>Waiting for others</>;
}

/** Group ke jo log abhi call mein nahi: aik dabane se ghanti. */
function Ask({ call, folk }: { call: Call; folk: readonly Mate[] }) {
  const me = useMe().username;
  const chat = useApp((s) => s.chats.get(call.chat));
  const people = useApp((s) => s.people);
  const inside = folk.filter((m) => m.stage !== 'ringing').length + 1;
  const ringing = new Set(folk.filter((m) => m.stage === 'ringing').map((m) => m.who));
  const rest = [...chat?.members.keys() ?? []].filter((u) => u !== me && !folk.some((m) => m.who === u && m.stage !== 'ringing'))
    .map((u) => ({ u, name: people.get(u)?.name ?? u, on: !!people.get(u)?.online })).sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name));
  return (
    <div className="call-gears call-ask" role="group" aria-label="Ring someone">
      <p className="call-ask-head">{!rest.length ? 'Everyone in this group is here' : inside >= MOST ? `This call is full. Up to ${MOST} people can talk at once.` : 'Not in the call yet'}</p>
      {inside < MOST && rest.map(({ u, name, on }) => (
        <div key={u} className="call-ask-row"><Face username={u} asleep={!on && !ringing.has(u)} className="" /><span className="cut" dir="auto">{name}</span>
          {ringing.has(u) ? <small>Ringing<Trio /></small> : <Button className="knock-do" aria-label={`Ring ${name}`} onClick={() => void ringMate(u, shortName(name))}>Ring</Button>}</div>
      ))}
    </div>
  );
}

export function GroupRoom({ call, folk, place }: { call: Call; folk: readonly Mate[]; place: Place }) {
  const title = useApp((s) => { const c = s.chats.get(call.chat); return c ? titleOf(s, c) : 'Group'; });
  const me = useMe().username;
  const choices = useCall((s) => s.mics.length > 1 || s.speakers.length > 1);
  const locked = useApp((s) => s.locked);
  const [panel, setPanel] = useState<'gears' | 'ask' | null>(null);
  const strip = place === 'strip';
  const { stage } = call;
  const over = stage === 'over', coming = stage === 'incoming';
  const mode = coming ? 'in' : over ? 'over' : 'on';
  const keys = useRef<HTMLDivElement>(null);
  const was = useRef(mode);
  useLayoutEffect(() => { // Join dabane par naye button apni jagah narmi se
    if (was.current !== mode) move(keys.current, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 280 });
    was.current = mode;
  }, [mode]);
  const show = (what: 'gears' | 'ask') => setPanel(panel === what ? null : what);
  const open = mode === 'on' && !strip ? panel : null;
  return (
    <CircleStage folk={folk} me={me} here={stage === 'on'} muted={call.muted && mode === 'on'} over={over} live={(strip || place === 'room') && !locked} strip={strip}>
      <header className="call-top">
        <IconButton id="call-small" icon={over ? 'close' : 'down'} label={over ? 'Close' : 'Keep chatting during the call'} title={over ? 'Close' : 'Keep chatting'} onClick={putDown} />
        <span><Icon name="lock" />End-to-end encrypted</span>
        {stage === 'on' && <IconButton id="call-ask" icon="add" label="Ring someone" title="Ring someone" aria-expanded={open === 'ask'} onClick={() => show('ask')} />}
      </header>
      <div className="call-who">
        <h2 id="call-name" className="cut" dir="auto">{title}</h2>
        <p id="call-status" role="status"><GroupStatus call={call} folk={folk} /></p>
        <div role="status">{call.weak === 'me' && stage === 'on' && <p className="call-weak"><Icon name="weak" /><span className="cut">Your internet is weak</span></p>}</div>
        {call.tip && <p className="call-also">{call.tip}</p>}
      </div>
      <div ref={keys} className="call-foot">
        {open === 'gears' && <Gears done={() => setPanel(null)} />}
        {open === 'ask' && <Ask call={call} folk={folk} />}
        {over ? null : coming ? <div className="call-dock three">
          <Key id="call-chat" icon="chats" label="Chat" onClick={() => { silence(); toChat(call); }} />
          <Key id="call-answer" className="pent go nudge" icon="call" label="Join" onClick={() => void answer()} />
          <Key id="call-decline" className="red" icon="hang" label="Decline" onClick={hangUp} />
        </div> : <div className="call-dock">
          <div><Key id="call-mute" icon={call.muted ? 'mic-off' : 'mic'} label={call.muted ? 'Unmute' : 'Mute'} aria-pressed={call.muted} onClick={toggleMute} />
            {choices && !strip && <Key id="call-gear" icon="speaker" label="Sound" aria-expanded={open === 'gears'} onClick={() => show('gears')} />}</div>
          <Key id="call-end" className="pent stop" icon="hang" label="Leave" onClick={hangUp} />
          <div><Key id="call-chat" icon="chats" label="Chat" aria-pressed={strip} onClick={() => (strip ? shrink(false) : toChat(call))} />
            <Key id="call-smile" icon="smile" label="Smile" disabled={!folk.some(talks)} onClick={sendLaugh} /></div>
        </div>}
      </div>
    </CircleStage>
  );
}
