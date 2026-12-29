// Aik dost ke sath sab calls, taaza pehle. Chat ke messages se banti hai: server nahi jaanta ke kis ne kis ko kab call ki.
import { useEffect, useMemo, useState } from 'react';
import { clock, dayName, shortName, spokenFor } from '../lib/format';
import { callsOf, spanText, type Past } from '../lib/talks';
import { signedOut } from '../state/sync';
import { startCall } from '../state/call';
import { clearCalls, deleteCall, loadCalls } from '../state/callbook';
import { openChat } from '../state/open';
import { blockedBy, isAsleep, peer, titleOf } from '../state/select';
import { set, useApp, useMe } from '../state/store';
import type { Chat } from '../types';
import { Button, Doing, Face, Icon, IconButton, Trio } from '../ui/basics';
import { Box, Tile, Title } from '../ui/Win';

const close = () => set({ info: null });
const HOW = { missed: ['No answer', 'Missed'], declined: ['Declined', 'You declined'], failed: ['Did not connect', 'Did not connect'] } as const;

function Row({ past, name, drop }: { past: Past; name: string; drop?: () => void }) {
  const { mine, how, seconds, ts } = past;
  const missed = how === 'missed' && !mine;
  return (
    <li className={`past${missed ? ' past-missed' : how === 'ended' ? '' : ' past-quiet'}`}>
      <i className={mine ? '' : 'past-in'} aria-hidden="true"><Icon name="arrow" /></i>
      <span className="opt-words"><strong className="cut">{mine ? 'You' : <span dir="auto">{name}</span>} called</strong><small>{clock(ts)}</small></span>
      <em>{how === 'ended' ? spokenFor(seconds) : HOW[how][mine ? 0 : 1]}</em>
      <IconButton icon="bin" className="past-drop" label={`Delete the call at ${clock(ts)}`} title="Delete" disabled={!drop} onClick={drop} />
    </li>
  );
}

export function CallHistory({ id }: { id: string }) {
  const chat = useApp((s) => s.chats.get(id));
  return chat ? <Whole chat={chat} /> : null;
}
function Whole({ chat }: { chat: Chat }) {
  const { id } = chat;
  const me = useMe().username;
  const title = useApp((s) => titleOf(s, chat));
  const person = useApp((s) => peer(s, chat));
  const asleep = useApp((s) => isAsleep(s, chat));
  const can = useApp((s) => { const p = peer(s, chat); return !!p?.friend && !p.keyChanged && !blockedBy(s, chat); });
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [clearing, setClearing] = useState(false);
  const look = async (more: number, pages: number) => {
    setBusy(true);
    setFailed(false);
    try { await loadCalls(id, more, pages); } catch (e) { if (signedOut(e)) return; setFailed(true); }
    setBusy(false);
  };
  useEffect(() => { void look(12, 4); }, [id]);
  const calls = useMemo(() => callsOf(chat, me), [chat, me]);
  const days = useMemo(() => {
    const all = new Map<string, Past[]>();
    for (const c of calls) { const day = dayName(c.ts); all.set(day, [...all.get(day) ?? [], c]); }
    return [...all];
  }, [calls]);
  const talked = calls.filter((c) => c.how === 'ended');
  const name = shortName(title);
  return (
    <>
      <header className="page-head"><IconButton icon="close" label="Close" onClick={close} /><h2 id="info-title">Calls</h2>
        {calls.length > 0 && <Button id="calls-clear" className="past-clear" disabled={clearing || busy} onClick={() => void clearCalls(id, () => setClearing(true)).then(() => setClearing(false))}>{clearing ? <Doing>Clearing</Doing> : <><Icon name="bin" />Clear all</>}</Button>}</header>
      <div className="w-body">
        <div className="w-top">
          {person && <Face username={person.username} asleep={asleep} className="" />}
          <strong className="info-name" dir="auto">{title}</strong>
          {calls.length > 0 && <p className="info-id">{talked.length ? `${talked.length} ${talked.length === 1 ? 'call' : 'calls'}, ${spanText(talked.reduce((n, c) => n + c.seconds, 0))}${chat.more ? ` since ${dayName(calls.at(-1)!.ts)}` : ''}` : 'You have not talked yet'}</p>}
        </div>
        <div className="tiles">
          <Tile icon="call" disabled={!can} onClick={() => { close(); void startCall(id); }}>Call</Tile>
          <Tile icon="chats" onClick={() => { close(); void openChat(id); }}>Message</Tile>
          <Tile icon="clock" disabled={!can} onClick={() => set({ info: null, later: id })}>Later</Tile>
        </div>
        {days.map(([day, list]) => <div key={day}><Title>{day}</Title><Box><ul className="pasts">{list.map((c) => <Row key={c.cid} past={c} name={name} drop={!clearing && chat.items.get(c.cid)?.id ? () => void deleteCall(id, c.cid) : undefined} />)}</ul></Box></div>)}
        {busy ? <p className="past-end">{calls.length ? <Doing>Looking for older calls</Doing> : <Trio />}</p>
          : failed ? <p className="past-end">Older calls could not be loaded. <Button className="link" onClick={() => void look(12, 6)}>Try again</Button></p>
            : chat.more ? <p className="past-end">{!calls.length && <>No calls in your recent messages. </>}<Button id="calls-older" className="set-soft" onClick={() => void look(12, 8)}>Show older calls</Button></p>
              : <p className="past-end">{calls.length ? 'No older calls' : `No calls with ${name}`}</p>}
      </div>
    </>
  );
}
