// Ek hi dialog, mukhtalif safhe: contact, group, requests, blocked, admin, report, forward.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { lastSeen } from '../lib/format';
import { toast, useWide } from '../lib/motion';
import { api, errorText } from '../lib/net';
import type { Chat, Person, Relation, Stub } from '../types';
import { block, goToMessage, loadEdits, relate, unstar } from '../state/actions';
import { openChat } from '../state/open';
import { leaveSettings } from '../state/settings';
import { readStar } from '../state/read';
import { directId, personName, previewIn, relationOf, tintOf, titleOf } from '../state/select';
import { get, set, useApp, useMe, type InfoView } from '../state/store';
import { Avatar, Button, IconButton } from '../ui/basics';
import { LinesGhost } from '../ui/Ghost';
import { Dialog } from '../ui/Dialog';
import { Opt } from '../ui/Set';
import { Box, Field, Head, Someone, Title } from '../ui/Win';
import { whenText } from '../screens/Message';
import { leaveLibrary } from '../state/library';
import { CallHistory } from './Calls';
import { ChatInfo } from './ChatInfo';
import { Library } from './Library';
import { Forward, Sample, Share } from './Pass';

const close = () => set({ info: null });

export function Info() {
  const info = useApp((s) => s.info);
  const current = useApp((s) => s.current);
  const wide = useWide();
  const settings = useApp((s) => !!s.settings);
  const chat = info?.view === 'chat' || info?.view === 'library' ? info.chat : null;
  const beside = wide && !!chat && chat === current && !settings; // chauri screen par kamre ke sath, us ke upar nahi
  // Band hote waqt bhi wahi shakal rahe, warna jane ki harkat bigar jati hai.
  const look = useRef({ className: '', beside });
  const page = !!chat || info?.view === 'calls';
  const of = chat ?? (info?.view === 'calls' || info?.view === 'message' || info?.view === 'edits' ? info.chat : info?.view === 'forward' ? info.item.chat : null); // kis kamre ka rang
  const tint = useApp((s) => (of ? tintOf(s, of) : null));
  if (info) look.current = { className: page ? `win page right k${tint}${beside ? ' beside' : ''}` : `win bottom${tint === null ? '' : ` k${tint}`}`, beside };
  return (
    <Dialog id="info" open={!!info} modal={!look.current.beside} onClose={close} onBack={info?.view === 'library' ? leaveLibrary : undefined} labelledby="info-title" className={look.current.className}>
      {info && <View key={`${info.view} ${chat ?? ''}`} info={info} />}
    </Dialog>
  );
}
function View({ info }: { info: InfoView }) {
  switch (info.view) {
    case 'chat': return <ChatInfo id={info.chat} />;
    case 'calls': return <CallHistory id={info.chat} />;
    case 'library': return <Library id={info.chat} root={!!info.root} />;
    case 'person': return <GroupMember person={info.person} />;
    case 'report': return <Report person={info.person} />;
    case 'forward': return <Forward item={info.item} />;
    case 'share': return <Share shared={info.shared} />;
    case 'requests': return <Requests />;
    case 'blocked': return <Blocked />;
    case 'starred': return <Starred />;
    case 'contacts': return <Contacts />;
    case 'edits': return <EditHistory chatId={info.chat} cid={info.cid} />;
    case 'message': return <MessageInfo chatId={info.chat} cid={info.cid} />;
  }
}
const Sheet = ({ title, children }: { title: string; children: ReactNode }) => <><Head id="info-title" title={title} onClose={close} />{children}</>;

// ---------- log ----------
/** Kisi shakhs ke liye munasib buttons, us se taalluq ke hisaab se. Qatar ke aakhir mein. */
export function PersonButtons({ person, relation, done }: { person: Stub; relation: Relation; done?: () => void }) {
  const go = (path: Parameters<typeof relate>[0]) => () => void relate(path, person.username).then((ok) => { if (ok) done?.(); });
  const quiet = (label: string) => <Button className="set-soft" onClick={go('unlink')}>{label}</Button>;
  const main = (label: string, path: 'request' | 'accept') => <Button className="set-main" onClick={go(path)}>{label}</Button>;
  if (relation === 'none') return main('Add', 'request');
  if (relation === 'sent') return quiet('Take back');
  if (relation === 'received') return <>{quiet('Decline')}{main('Accept', 'accept')}</>;
  if (relation === 'blocked') return quiet('Unblock');
  return <Button className="set-main" onClick={() => { set({ add: false, info: null }); void openChat(directId(get().me!.username, person.username)); }}>Open chat</Button>;
}
/** Shakhs aur us ke buttons aik qatar mein. Jis ne darkhwast bheji us ke naam ke neeche Block bhi. */
export const PersonRow = ({ person, relation, done }: { person: Stub; relation: Relation; done?: () => void }) => (
  <Someone username={person.username} name={person.name} note={relation === 'sent' ? 'Waiting for an answer' : <>@{person.username}{relation === 'received' && <Button className="w-block" onClick={() => void block(person)}>Block</Button>}</>}>
    <PersonButtons person={person} relation={relation} done={done} />
  </Someone>
);

/** Group ka saathi jo contact nahi hai. */
function GroupMember({ person }: { person: Person }) {
  const relation = useApp((s) => relationOf(s, person.username));
  return (
    <Sheet title="Group member">
      <Box><PersonRow person={person} relation={relation} /></Box>
      <Box>
        {relation !== 'blocked' && <Opt icon="block" tone={25} danger onClick={() => void block(person)}>Block</Opt>}
        <Opt icon="flag" tone={25} danger onClick={() => set({ info: { view: 'report', person } })}>Report</Opt>
      </Box>
    </Sheet>
  );
}

function Requests() {
  const { username } = useMe();
  const { requests, sent } = useApp((s) => s.server);
  const done = () => { const { server } = get(); if (!server.requests.length && !server.sent.length) close(); };
  const rows = (list: Stub[], relation: Relation) => <Box>{list.map((p) => <PersonRow key={p.username} person={p} relation={relation} done={done} />)}</Box>;
  return (
    <Sheet title="Contact requests">
      {!requests.length && !sent.length && <div className="w-none"><Avatar seed={username} asleep look={null} /><p>No requests right now. When someone wants to add you, it appears here.</p></div>}
      {requests.length > 0 && rows(requests, 'received')}
      {sent.length > 0 && <><Title>You asked</Title>{rows(sent, 'sent')}</>}
    </Sheet>
  );
}

/** Saare contacts: jo abhi online hain woh upar. Naam yaad na ho to yahan se chat kholein, chahe chat mita di gayi ho. */
function Contacts() {
  const me = useMe();
  const people = useApp((s) => s.people);
  const [word, setWord] = useState('');
  const all = [...people.values()].filter((p) => p.friend).sort((a, b) => a.name.localeCompare(b.name));
  const w = word.trim().toLowerCase();
  const list = w ? all.filter((p) => p.name.toLowerCase().includes(w) || p.username.includes(w)) : all;
  const here = list.filter((p) => p.online);
  const away = list.filter((p) => !p.online);
  const open = (username: string) => { close(); void openChat(directId(me.username, username)); };
  const self = !w || me.name.toLowerCase().includes(w) || me.username.includes(w) || 'yourself'.startsWith(w);
  const rows = (some: Person[]) => <Box>{some.map((p) => <Someone key={p.username} username={p.username} name={p.name} asleep={!p.online} note={!p.online && p.lastSeen ? lastSeen(p.lastSeen) : `@${p.username}`} onClick={() => open(p.username)} />)}</Box>;
  return (
    <Sheet title="Contacts">
      {all.length > 5 && <Field id="contacts-find" type="search" icon="search" placeholder="Find a contact" aria-label="Find a contact" value={word} onChange={(e) => setWord(e.target.value)} />}
      <div id="contacts-list">
        {self && <Box><Someone className="own" username={me.username} name="You" note="Message yourself" onClick={() => open(me.username)} /></Box>}
        {here.length > 0 && <><Title end={here.length}>Online now</Title>{rows(here)}</>}
        {away.length > 0 && <><Title end={away.length}>{here.length ? 'Everyone else' : 'Everyone'}</Title>{rows(away)}</>}
      </div>
      {!all.length && <p className="hint w-low">No contacts yet. Close this and tap + to add someone.</p>}
      {all.length > 0 && !list.length && !self && <p className="hint w-low">No contact with that name.</p>}
    </Sheet>
  );
}

function Blocked() {
  const blocked = useApp((s) => s.server.blocked);
  const done = () => { if (!get().server.blocked.length) close(); };
  return <Sheet title="Blocked people"><Box>{blocked.map((p) => <PersonRow key={p.username} person={p} relation="blocked" done={done} />)}</Box></Sheet>;
}

function Report({ person }: { person: Stub }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const send = async () => {
    if (!reason.trim()) return setError('Describe what happened.');
    try {
      await api('report', { username: person.username, reason });
      close();
      setTimeout(() => toast('Your report was sent to the admin.')); // dialog band hone ke baad
    } catch (e) { setError(errorText(e)); }
  };
  return (
    <Sheet title={`Report ${person.name}`}>
      <textarea className="w-area" maxLength={500} dir="auto" aria-label="What happened?" placeholder="What happened?" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="error" role="alert">{error}</p>
      <Button className="primary w-big" onClick={() => void send()}>Send report</Button>
      <p className="hint w-low">The admin sees what you write here, your username and theirs. The admin cannot see your messages.</p>
    </Sheet>
  );
}

// ---------- message ki maloomat: kis ne parha, kis tak pohancha ----------
function MessageInfo({ chatId, cid }: { chatId: string; cid: string }) {
  const me = useMe();
  const chat = useApp((s) => s.chats.get(chatId));
  const item = chat?.items.get(cid);
  const people = useApp((s) => s.people);
  if (!chat || !item?.id) return <Sheet title="Message info"><p className="hint w-low">This message is no longer in the chat.</p></Sheet>;
  const id = item.id;
  const others = [...chat.members.values()].filter((m) => m.username !== me.username);
  const seen = others.filter((m) => m.read >= id);
  const groups: [string, typeof others][] = [
    ['Seen', seen],
    ['Delivered', others.filter((m) => m.read < id && m.delivered >= id)],
    ['Not delivered yet', others.filter((m) => m.delivered < id && m.read < id)],
  ];
  return (
    <Sheet title="Message info">
      <Sample item={item} />
      <p className="hint w-low">Sent {whenText(item.ts)}</p>
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <Fragment key={title}><Title end={title === 'Seen' && others.length > 1 ? `${seen.length} of ${others.length}` : undefined}>{title}</Title>
          <Box>{list.map((m) => <Someone key={m.username} username={m.username} name={personName({ me, people }, m.username)} note={`@${m.username}`} />)}</Box></Fragment>
      ))}
      {me.noReceipts && <p className="hint w-low">You turned off read receipts, so you cannot see who read your messages.</p>}
    </Sheet>
  );
}

// ---------- purani likhai ----------
function EditHistory({ chatId, cid }: { chatId: string; cid: string }) {
  const item = useApp((s) => s.chats.get(chatId)?.items.get(cid));
  const [list, setList] = useState<{ ts: number; text: string }[] | null>(null);
  useEffect(() => { if (item?.id) loadEdits(item).then(setList, (e: unknown) => { toast(errorText(e)); setList([]); }); }, [item?.id]);
  if (!item) return <Sheet title="Edit history"><p className="hint w-low">This message is no longer in the chat.</p></Sheet>;
  return (
    <Sheet title="Edit history">
      <Title>Now</Title><p className="w-text" dir="auto">{item.content?.text}</p>
      {list === null && <LinesGhost count={2} />}
      {list && !list.length && <p className="hint w-low">No earlier versions are kept for this message.</p>}
      {list && [...list].reverse().map((e) => (
        <Fragment key={e.ts}><Title>Before {whenText(e.ts)}</Title><p className="w-text" dir="auto">{e.text}</p></Fragment>
      ))}
    </Sheet>
  );
}

// ---------- sitara lage messages ----------
function Starred() {
  const me = useMe();
  const all = useApp((s) => s.stars);
  const chats = useApp((s) => s.chats);
  // Har nakal yahin khulti hai, aur sirf jab list badle.
  const list = useMemo(() => Object.entries(all).sort((a, b) => b[1].at - a[1].at).map(([cid, star]) => ({ cid, star, content: readStar(me, cid, star) })), [all, me]);
  return (
    <Sheet title="Starred messages">
      {!list.length && <p className="hint starred-empty">Star a message from its menu to keep it here. Stars stay on this device only.</p>}
      <ol className="starred">
        {list.map(({ cid, star, content }) => {
          const chat = chats.get(star.chat);
          return (
            <li key={cid}>
              <Button className="star-open" disabled={!chat} onClick={() => void leaveSettings(() => { close(); void goToMessage(star.chat, cid); })}>
                <StarLine chat={chat} from={star.from} text={previewIn(get(), chat, content)} ts={star.ts} />
              </Button>
              <IconButton icon="close" label="Unstar" title="Unstar" onClick={() => unstar(cid)} />
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}
function StarLine({ chat, from, text, ts }: { chat: Chat | undefined; from: string; text: string; ts: number }) {
  const who = useApp((s) => personName(s, from));
  const where = useApp((s) => (chat ? titleOf(s, chat) : 'Chat no longer available'));
  return (
    <span className="row-main">
      <strong className="cut" dir="auto">{chat?.kind === 'group' ? `${who} in ${where}` : who === 'You' ? `You to ${where}` : who}</strong>
      <span className="cut" dir="auto">{text}</span>
      <small>{whenText(ts)}</small>
    </span>
  );
}
