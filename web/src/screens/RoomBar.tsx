// Group ki chalti call, us se bahar se: chat ke upar ki patti, aur Calls ke khane mein "On now" aur groups.
import { useMemo } from 'react';
import { shortName } from '../lib/format';
import { someNames } from '../lib/talks';
import { useCall } from '../state/call';
import { startRoom, useRooms } from '../state/room';
import { onlyAdmins, tintOf } from '../state/select';
import { set, useApp } from '../state/store';
import type { RoomState } from '../types';
import { Avatar, Button, Face, IconButton } from '../ui/basics';

const useNames = (room: RoomState | undefined) => useApp((s) => (room ? someNames([...room.folk].sort((a, b) => Number(b.u === s.me?.username) - Number(a.u === s.me?.username)).map((f) => (f.u === s.me?.username ? 'You' : shortName(s.people.get(f.u)?.name ?? f.u)))) : ''));
const Pile = ({ room }: { room: RoomState }) => <span className="pile" aria-hidden="true">{room.folk.slice(0, 4).map((f) => <Face key={f.u} username={f.u} className="" />)}{room.folk.length > 4 && <b>+{room.folk.length - 4}</b>}</span>;

export function RoomBar({ chat }: { chat: string }) {
  const room = useRooms((s) => s.rooms.get(chat));
  const here = useCall((s) => s.call?.chat === chat && s.call.stage !== 'over');
  const names = useNames(room);
  if (!room || here) return null;
  return (
    <div id="room-bar" className="pinbar room-bar" role="status">
      <Pile room={room} /><span className="opt-words"><strong className="cut">Voice call</strong><small className="cut" dir="auto">{names}</small></span>
      <Button id="room-join" className="knock-do now" onClick={() => startRoom(chat)}>Join</Button>
    </div>
  );
}

function Now({ room }: { room: RoomState }) {
  const title = useApp((s) => s.chats.get(room.chat)?.title ?? 'Group');
  const tint = useApp((s) => tintOf(s, room.chat));
  const here = useCall((s) => s.call?.chat === room.chat && s.call.stage !== 'over');
  const names = useNames(room);
  return (
    <div className={`on-now k${tint}`}>
      <Pile room={room} /><span className="opt-words"><strong className="cut" dir="auto">{title}</strong><small className="cut" dir="auto">{names}</small></span>
      <Button className="knock-do now" onClick={() => startRoom(room.chat)}>{here ? 'Open' : 'Join'}</Button>
    </div>
  );
}
export function OnNow() {
  const rooms = useRooms((s) => s.rooms);
  const chats = useApp((s) => s.chats);
  const list = [...rooms.values()].filter((r) => chats.has(r.chat));
  return list.length ? <section className="knocks" aria-label="On now">{list.map((r) => <Now key={r.chat} room={r} />)}</section> : null;
}

function GroupLine({ id }: { id: string }) {
  const chat = useApp((s) => s.chats.get(id))!;
  const tint = useApp((s) => tintOf(s, id));
  const awake = useApp((s) => [...chat.members.keys()].filter((u) => s.people.get(u)?.online).length);
  const quiet = useApp((s) => onlyAdmins(s, chat));
  const note = `${chat.members.size} people${awake ? `, ${awake} awake` : ''}`;
  return (
    <div className={`call-row k${tint}`}>
      <Button className="opt" aria-label={`${chat.title}, ${note}`} onClick={() => set({ info: { view: 'chat', chat: id } })}>
        <Avatar photo={chat.photo} seed={id} group className="" /><span className="opt-words"><strong className="cut" dir="auto">{chat.title}</strong><small className="cut">{note}</small></span></Button>
      {!quiet && <IconButton icon="call" label={`Call ${chat.title}`} title="Group call" onClick={() => startRoom(id)} />}
    </div>
  );
}
/** Mere groups, haal mein jin mein baat hui woh pehle. */
export function Groups() {
  const chats = useApp((s) => s.chats);
  const list = useMemo(() => [...chats.values()].filter((c) => c.kind === 'group' && c.members.size > 1).sort((a, b) => (b.last?.ts ?? 0) - (a.last?.ts ?? 0)).map((c) => c.id), [chats]);
  return list.length ? <section id="call-groups" aria-label="Groups"><div className="w-title"><h3>Groups</h3></div><div className="call-rows">{list.slice(0, 12).map((id) => <GroupLine key={id} id={id} />)}</div></section> : null;
}
