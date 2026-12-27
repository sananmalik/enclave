// Chat ki maloomat: contact, group ya apni chat. Upar chehra aur chaar kaam, phir safed dabbe. Qataar par maujooda haalat likhi hai, dabane par badalti hai.
import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { safetyNumber } from '../lib/crypto';
import { autoOn } from '../lib/auto';
import { lastSeen, sizeText } from '../lib/format';
import { fileBlob, onDevice, photoUrl } from '../lib/media';
import { onPhone, toast } from '../lib/motion';
import { errorText } from '../lib/net';
import type { Chat, Item, Person } from '../types';
import { block, clearChat, deleteChat, exportChat, keepOut, leaveGroup, letIn, makeGroupLink, openViewer, removeContact, runsGroup, setAdmin, setGroupRules, setNickname, setTimer, setVerified, setWallpaper, SLOW, stopGroupLink, timerName, TIMERS, toggleMute, WALLPAPERS } from '../state/actions';
import { openWall } from '../state/board';
import { loadUsage, useUsage } from '../state/library';
import { goBack, openChat } from '../state/open';
import { blockedBy, directId, faceOf, isAsleep, isOwn, onlyAdmins, peer, personName, photoOf, photosOf, titleOf } from '../state/select';
import { get, set, useApp, useMe } from '../state/store';
import { whenText } from '../screens/Message';
import { Avatar, Button, Icon, IconButton } from '../ui/basics';
import { MoodSign } from '../ui/Mood';
import { QR } from '../ui/QR';
import { Choice, Opt } from '../ui/Set';
import { Box, Fold, Someone, Tile, Title } from '../ui/Win';
import { ScheduledList } from './Schedule';

const close = () => set({ info: null });
const RED = 25;

export function ChatInfo({ id }: { id: string }) {
  const me = useMe();
  const chat = useApp((s) => s.chats.get(id));
  const title = useApp((s) => (chat ? titleOf(s, chat) : ''));
  const photo = useApp((s) => (chat ? photoOf(s, chat) : null));
  const person = useApp((s) => (chat ? peer(s, chat) : undefined));
  const face = useApp((s) => (chat ? faceOf(s, chat) : undefined));
  const asleep = useApp((s) => !!chat && isAsleep(s, chat));
  const awake = useApp((s) => (chat?.kind === 'group' ? [...chat.members.keys()].filter((u) => u === s.me!.username || s.people.get(u)?.online).length : 0));
  const own = isOwn(id);
  if (!chat || (chat.kind === 'direct' && !person && !own)) return null;
  const runs = chat.kind === 'group' && runsGroup(chat, me.username);
  const about = person?.about || chat.about;
  const now = person?.online ? 'online' : person?.lastSeen ? lastSeen(person.lastSeen).replace('L', 'l') : '';
  const count = chat.members.size;
  return (
    <>
      <header className="page-head"><IconButton icon="close" label="Close" onClick={close} /><h2 id="info-title">{own ? 'Chat info' : person ? 'Contact info' : 'Group info'}</h2>
        {runs && <IconButton id="group-edit" icon="edit" label="Edit name, photo or members" title="Edit group" onClick={() => set({ info: null, group: { chat: id } })} />}</header>
      <div className="w-body">
        <div className="w-top">
          <Avatar photo={photo} seed={id} face={face} group={chat.kind === 'group'} asleep={asleep} />
          <strong className="info-name" dir="auto">{title}</strong>
          <p className="info-id" dir="auto">{own ? 'Only you can see this chat' : person ? `@${person.username}${now && `, ${now}`}` : `${count} ${count === 1 ? 'person' : 'people'}${awake > 1 ? `, ${awake} online` : ''}`}</p>
          {person && <p className="info-mood"><MoodSign username={person.username} words /></p>}
          {about && <p className="w-say" dir="auto">{about}</p>}
        </div>
        <Doors chat={chat} own={own} />
        <Photos chat={chat} />
        <ScheduledList chat={id} />
        {chat.kind === 'group' && <><People chat={chat} runs={runs} /><Title>Group settings</Title></>}
        <Box>
          {runs && <Rules chat={chat} />}
          <Timer chat={chat} />
          <Wallpaper chat={chat} />
          {person && <><Nickname person={person} /><Verify person={person} /></>}
        </Box>
        <Ends chat={chat} person={person} />
      </div>
    </>
  );
}

/** Panel kamre ke sath khula hai to khula rehta hai; poore safhe wala pehle band hota hai, taake focus agle kaam ko mile. */
const leave = () => { if (document.querySelector('#info:modal')) flushSync(close); };
const seek = () => document.getElementById('seek-open')?.click();

/** Roz ke chaar kaam. */
function Doors({ chat, own }: { chat: Chat; own: boolean }) {
  const { id } = chat;
  const muted = useApp((s) => !!s.muted[id]);
  const quiet = useApp((s) => !!blockedBy(s, chat) || onlyAdmins(s, chat));
  const search = () => { leave(); if (get().current === id) seek(); else void openChat(id).then(() => setTimeout(seek)); };
  const wall = () => { set({ info: null, tab: 'wall', finding: false }); openWall(id); if (onPhone() && get().current) goBack(); };
  return (
    <div className="tiles">
      <Tile icon="search" onClick={search}>Search</Tile>
      {!(own && chat.unused) && <Tile icon="board" onClick={wall}>Wall</Tile>}
      <Tile icon="clock" disabled={quiet} onClick={() => set({ schedule: id })}>Schedule</Tile>
      {!own && <Tile icon="mute" role="switch" aria-checked={muted} aria-label="Mute notifications" onClick={() => toggleMute(id)}>{muted ? 'Muted' : 'Mute'}</Tile>}
    </div>
  );
}

function Photos({ chat }: { chat: Chat }) {
  const photos = photosOf(chat).filter((i) => i.content!.file!.thumb).reverse().slice(0, 4);
  const use = useUsage((s) => s.chats?.find((c) => c.chat === chat.id));
  useEffect(() => { void loadUsage(); }, [chat.id]);
  return (
    <Box>
      <Button id="library-open" className="opt plain" onClick={() => set({ info: { view: 'library', chat: chat.id } })}><span className="opt-words"><strong>Photos, files and links</strong></span>{use && <em title={sizeText(use.bytes)}>{use.files}</em>}<Icon name="back" className="out" /></Button>
      {photos.length > 0 && <div className="shots">{photos.map((i) => <Shot key={i.cid} item={i} />)}</div>}
    </Box>
  );
}
function Shot({ item }: { item: Item }) {
  const file = item.content!.file!;
  const [url, setUrl] = useState(() => photoUrl(file.thumb!));
  useEffect(() => {
    if (!autoOn(get(), 'photos') && !onDevice(file.id!)) return; // chhoti tasveer kaafi hai
    let gone = false;
    fileBlob(file).then((f) => { if (!gone) setUrl(f.url); }, () => {});
    return () => { gone = true; };
  }, [file.id]);
  return <Button aria-label={`Photo, ${whenText(item.ts)}`} onClick={(e) => void openViewer(item, e.currentTarget)}><img src={url} alt="" /></Button>;
}

/** Ghaib hone wale messages. Group mein sirf malik ya admin badal sakta hai. */
function Timer({ chat }: { chat: Chat }) {
  const me = useMe();
  const can = chat.kind === 'direct' || runsGroup(chat, me.username);
  return (
    <Fold icon="clock" tone={220} name="Disappearing messages" value={timerName(chat.ttl)}>
      <fieldset disabled={!can}><Choice id="timer" name="timer" legend="Messages disappear after" list={TIMERS} value={chat.ttl} onPick={(ttl) => void setTimer(chat, ttl)} /></fieldset>
      <p className="hint">{chat.ttl ? `New messages disappear${isOwn(chat.id) ? '' : ' for everyone'} after this time. Messages sent before you turned it on stay.` : 'Messages follow the server setting.'}{!can && ' Only the group owner or an admin can change this.'}</p>
    </Fold>
  );
}

/** Har chat ka apna parda, mere sab devices par. */
function Wallpaper({ chat }: { chat: Chat }) {
  const wall = useApp((s) => s.walls[chat.id] ?? '');
  return (
    <Fold icon="brush" tone={300} name="Wallpaper" value={WALLPAPERS.find(([id]) => id === wall)?.[1] ?? 'None'}>
      <div className="w-six"><Choice name="wall" legend="Only you see it" list={WALLPAPERS} value={wall} onPick={(id) => setWallpaper(chat.id, id)} /></div>
    </Fold>
  );
}

/** Apna rakha hua naam. Sirf mujhe, mere sab devices par. */
function Nickname({ person }: { person: Person }) {
  const [name, setName] = useState(person.realName ? person.name : '');
  const save = () => { if (name.trim() !== (person.realName ? person.name : '')) { setNickname(person.username, name); toast(name.trim() ? 'Nickname saved' : 'Nickname removed'); } };
  return (
    <Fold icon="edit" tone={350} name="Nickname" value={person.realName ? person.name : 'Add'}>
      <div className="w-pad"><input id="nickname" aria-label="Nickname" maxLength={40} dir="auto" autoComplete="off" autoFocus placeholder={person.realName ?? person.name} value={name}
        onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></div>
      <p className="hint">Only you see it, on all your devices.{person.realName && ` Their own name: ${person.realName}`}</p>
    </Fold>
  );
}

/** Dost ki key sahi hone ki jaanch: number ya QR milao, phir "verified" ka nishan lagao. */
function Verify({ person }: { person: Person }) {
  return <Fold id="verify-open" icon="shield" tone={155} name="Security code" good={person.verified} value={person.verified ? 'Verified' : person.wasVerified ? 'Changed' : 'Not checked'}><Code person={person} /></Fold>;
}
function Code({ person }: { person: Person }) {
  const me = useMe();
  const groups = useMemo(() => safetyNumber(me, person), [me, person]);
  return (
    <>
      <p className="hint">Compare this code with the one on their phone, in person or on a call. If it is the same, no one is intercepting your messages.</p>
      <p id="safety" className="safety">{groups.map((g, i) => <span key={i}>{g}</span>)}</p>
      <div className="verify-qr"><QR text={groups.join('')} label="QR code of your security code with this contact" /></div>
      {person.wasVerified && <p id="was-verified" className="hint verify-lost">You had verified this contact, but their key has changed. Compare the new code before you trust it.</p>}
      <div className="w-pad">
        {person.verified
          ? <Button id="unverify" className="set-soft" onClick={() => setVerified(person, false)}>Remove verified mark</Button>
          : <Button id="verify" className="set-main" onClick={() => setVerified(person, true)} disabled={person.keyChanged}>The codes match</Button>}
      </div>
    </>
  );
}

/** Safha ke aakhir ke kaam: wapas na hone wale surkh. */
function Ends({ chat, person }: { chat: Chat; person: Person | undefined }) {
  const me = useMe();
  const { id } = chat;
  const owner = chat.owner === me.username;
  const red = (icon: 'bin' | 'minus' | 'block' | 'flag' | 'exit', name: string, onClick: () => void) => <Opt icon={icon} tone={RED} danger onClick={onClick}>{name}</Opt>;
  if (isOwn(id) && chat.unused && !chat.last) return null; // abhi kuch likha hi nahi
  return (
    <>
      <Box>
        <Opt icon="save" tone={255} end={false} onClick={() => void exportChat(id)}>Export chat</Opt>
        {red('bin', 'Clear chat', () => void clearChat(id))}
        {chat.kind === 'group' ? red(owner ? 'bin' : 'exit', owner ? 'Delete group' : 'Leave group', () => void leaveGroup(chat, owner))
          : red('bin', 'Delete chat', () => void deleteChat(id).then((done) => { if (done) close(); }))}
      </Box>
      {person && <Box>
        {red('minus', 'Remove contact', () => void removeContact(person))}
        {red('block', 'Block', () => void block(person))}
        {red('flag', 'Report', () => set({ info: { view: 'report', person } }))}
      </Box>}
    </>
  );
}

// ---------- group ----------
function People({ chat, runs }: { chat: Chat; runs: boolean }) {
  const place = (u: string) => (u === chat.owner ? 0 : chat.admins.includes(u) ? 1 : 2);
  const list = [...chat.members.keys()].sort((a, b) => place(a) - place(b)); // malik, admins, phir baqi
  return (
    <>
      {runs && <JoinRequests chat={chat} />}
      <Title end={runs && <Button id="group-add" onClick={() => set({ info: null, group: { chat: chat.id } })}><Icon name="plus" />Add</Button>}>People</Title>
      <Box id="members">
        {list.map((u) => <Member key={u} chat={chat} username={u} />)}
        {runs && <GroupLink chat={chat} />}
      </Box>
    </>
  );
}
function Member({ chat, username }: { chat: Chat; username: string }) {
  const me = useMe();
  const who = useApp((s) => s.people.get(username));
  const [open, setOpen] = useState(false);
  const self = username === me.username;
  const admin = chat.admins.includes(username);
  const tag = chat.owner === username ? 'Owner' : admin ? 'Admin' : null;
  const go = () => {
    if (!who!.friend) return set({ info: { view: 'person', person: who! } });
    close();
    void openChat(directId(me.username, username));
  };
  const row = <Someone username={username} name={personName({ me, people: get().people }, username)} note={who?.online ? 'Online' : `@${username}`} tag={tag} asleep={!!who?.friend && !who.online} onClick={self || !who ? undefined : go} />;
  if (self || chat.owner !== me.username) return row;
  return (
    <>
      <div className="w-more">{row}<IconButton icon="dots" label={`More for ${who?.name ?? username}`} aria-expanded={open} onClick={() => setOpen(!open)} /></div>
      {open && <div className="w-in w-pad"><Button className="set-soft" onClick={() => { setOpen(false); void setAdmin(chat, username, !admin); }}>{admin ? 'Remove admin' : 'Make admin'}</Button></div>}
    </>
  );
}

/** Link se aaye log: manzoori ya inkaar. */
function JoinRequests({ chat }: { chat: Chat }) {
  const me = useMe();
  const people = useApp((s) => s.people);
  if (!chat.asking.length) return null;
  return (
    <><Title end={chat.asking.length}>Want to join</Title>
      <Box id="join-requests">{chat.asking.map((u) => (
        <Someone key={u} username={u} name={personName({ me, people }, u)} note={`@${u}`}>
          <Button className="set-soft" onClick={() => void keepOut(chat, u)}>Decline</Button>
          <Button className="set-main" disabled={!people.has(u)} onClick={() => void letIn(chat, u)}>Approve</Button>
        </Someone>
      ))}</Box></>
  );
}

/** Sirf admin bolen, aur dheema group. */
const Rules = ({ chat }: { chat: Chat }) => (
  <>
    <Fold icon="send" tone={40} name="Who can write" value={chat.announce ? 'Admins' : 'Everyone'}>
      <Choice id="announce" name="announce" legend="Who can send messages" list={[['all', 'Everyone'], ['admins', 'Only admins']] as const} value={chat.announce ? 'admins' : 'all'} onPick={(v) => void setGroupRules(chat, { announce: v === 'admins' })} />
    </Fold>
    <Fold icon="clock" tone={185} name="Slow mode" value={SLOW.find(([s]) => s === chat.slow)?.[1] ?? 'Off'}>
      <div className="w-six"><Choice id="slow" name="slow" legend="One message per person every" list={SLOW} value={chat.slow} onPick={(slow) => void setGroupRules(chat, { slow })} /></div>
      <p className="hint">The owner and admins are not limited.</p>
    </Fold>
  </>
);

/** Group ka link: kholne wala darkhwast bhejta hai. */
function GroupLink({ chat }: { chat: Chat }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { setLink(await makeGroupLink(chat)); } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast('Select the link and copy it.'); } };
  return (
    <div id="group-link">
      <Opt icon="link" tone={220} disabled={busy} aria-expanded={!!link} onClick={() => (link ? setLink('') : void make())}>Invite with a link</Opt>
      {link && (
        <div className="w-in w-pad">
          <input readOnly aria-label="Group invite link" value={link} onFocus={(e) => e.currentTarget.select()} />
          <QR text={link} />
          <p className="hint">Anyone with the link can ask to join, for 7 days. You approve each person here.</p>
          <div className="w-acts">
            <Button className="set-main" onClick={() => void copy()}>Copy link</Button>
            <Button className="set-soft danger" onClick={() => { void stopGroupLink(chat); setLink(''); }}>Turn off link</Button>
          </div>
        </div>
      )}
    </div>
  );
}
