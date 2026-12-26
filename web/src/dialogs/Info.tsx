// Ek hi dialog, mukhtalif safhe: contact, group, requests, blocked, admin, report, forward.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { safetyNumber } from '../lib/crypto';
import { fileBlob, onDevice, photoUrl } from '../lib/media';
import { deviceName, sizeText } from '../lib/format';
import { toast, useWide } from '../lib/motion';
import { api, errorText } from '../lib/net';
import type { Chat, Device, Item, Person, Relation, Stub } from '../types';
import { block, clearChat, deleteChat, keepOut, letIn, loadEdits, makeGroupLink, setGroupRules, setNickname, setVerified, setWallpaper, SLOW, stopGroupLink, WALLPAPERS, exportChat, runsGroup, setAdmin, setTimer, TIMERS, goToMessage, leaveGroup, openViewer, relate, removeContact, removePerson, toggleMute, unstar } from '../state/actions';
import { openChat } from '../state/open';
import { forward, sendTextTo } from '../state/outbox';
import { ScheduledList } from './Schedule';
import { QR } from '../ui/QR';
import { readStar } from '../state/read';
import { blockedBy, chatList, directId, onlyAdmins, peer, personName, photoOf, photosOf, previewIn, relationOf, tintOf, titleOf } from '../state/select';
import { shareTo, type Shared } from '../state/share';
import { ask, get, set, useApp, useMe, type InfoView } from '../state/store';
import { resync } from '../state/sync';
import { Avatar, Button, Face, Icon, IconButton, Line, PersonLine } from '../ui/basics';
import { LinesGhost } from '../ui/Ghost';
import { Dialog } from '../ui/Dialog';
import { MoodSign } from '../ui/Mood';
import { autoOn } from '../lib/auto';
import { whenText } from '../screens/Message';
import { leaveLibrary, loadUsage, useUsage } from '../state/library';
import { Library } from './Library';
import { Notifications } from './Notifications';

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
  const tint = useApp((s) => (chat ? tintOf(s, chat) : 0));
  if (info) look.current = { className: chat ? `page right${beside ? ` beside k${tint}` : ''}` : 'bottom', beside };
  return (
    <Dialog id="info" open={!!info} modal={!look.current.beside} onClose={close} onBack={info?.view === 'library' ? leaveLibrary : undefined} labelledby="info-title" className={look.current.className}>
      {info && <View key={`${info.view} ${chat ?? ''}`} info={info} />}
    </Dialog>
  );
}
function View({ info }: { info: InfoView }) {
  switch (info.view) {
    case 'chat': return <ChatInfo id={info.chat} />;
    case 'library': return <Library id={info.chat} root={!!info.root} />;
    case 'person': return <GroupMember person={info.person} />;
    case 'report': return <Report person={info.person} />;
    case 'forward': return <Forward item={info.item} />;
    case 'share': return <Share shared={info.shared} />;
    case 'requests': return <Requests />;
    case 'blocked': return <Blocked />;
    case 'admin': return <Admin />;
    case 'starred': return <Starred />;
    case 'contacts': return <Contacts />;
    case 'devices': return <Devices />;
    case 'notifications': return <Sheet title="Notifications"><Notifications /></Sheet>;
    case 'edits': return <EditHistory chatId={info.chat} cid={info.cid} />;
    case 'message': return <MessageInfo chatId={info.chat} cid={info.cid} />;
  }
}
const Sheet = ({ title, children }: { title: string; children: ReactNode }) => (
  <><header className="dialog-head"><h2 id="info-title">{title}</h2><IconButton icon="close" label="Close" onClick={close} /></header>{children}</>
);
const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <><header className="page-head"><IconButton icon="close" label="Close" onClick={close} /><h2 id="info-title">{title}</h2></header>{children}</>
);

// ---------- chat ki maloomat ----------
function ChatInfo({ id }: { id: string }) {
  const chat = useApp((s) => s.chats.get(id));
  const title = useApp((s) => (chat ? titleOf(s, chat) : ''));
  const photo = useApp((s) => (chat ? photoOf(s, chat) : null));
  const person = useApp((s) => (chat ? peer(s, chat) : undefined));
  const muted = useApp((s) => !!s.muted[id]);
  const online = !!person?.online;
  const tint = useApp((s) => tintOf(s, id));
  if (!chat || (chat.kind === 'direct' && !person)) return null;
  const mute = (
    <Button className="line" role="switch" aria-checked={muted} onClick={() => toggleMute(id)}><Icon name="mute" /><span>Mute notifications</span><i className="switch" /></Button>
  );
  return (
    <Page title={person ? 'Contact info' : 'Group info'}>
      <div className={`info-head k${tint}`}>
        <Avatar photo={photo} seed={id} face={person?.username} group={chat.kind === 'group'} asleep={!!person && !online} className={`big${online ? ' online' : ''}`} />
        <strong className="info-name" dir="auto">{title}</strong>
        {person && <p className="info-mood"><MoodSign username={person.username} words /></p>}
        <p className="info-id" dir="auto">{person ? `@${person.username}` : `Group, ${chat.members.size} members`}</p>
      </div>
      {person?.about && <section className="lines"><h3>About</h3><p className="about" dir="auto">{person.about}</p></section>}
      {!person && chat.about && <section className="lines"><h3>Description</h3><p className="about" dir="auto">{chat.about}</p></section>}
      <Photos chat={chat} />
      <Timer chat={chat} />
      <Wallpaper chat={chat} />
      <ScheduledList chat={id} />
      {person ? <Contact person={person} mute={mute} /> : <Group chat={chat} mute={mute} />}
    </Page>
  );
}

/** Ghaib hone wale messages. Group mein sirf malik ya admin badal sakta hai. */
function Timer({ chat }: { chat: Chat }) {
  const me = useMe();
  const can = chat.kind === 'direct' || runsGroup(chat, me.username);
  return (
    <section className="lines">
      <fieldset id="timer" className="segments" disabled={!can}><legend>Disappearing messages</legend>
        {TIMERS.map(([ttl, label]) => (
          <label key={ttl}><input type="radio" name="timer" value={ttl} checked={chat.ttl === ttl} onChange={() => void setTimer(chat, ttl)} /><span>{label}</span></label>
        ))}
      </fieldset>
      <p className="hint privacy-note">{chat.ttl ? 'New messages disappear for everyone after this time. Messages sent before you turned it on stay.' : 'Messages follow the server setting.'}{!can && ' Only the group owner or an admin can change this.'}</p>
    </section>
  );
}

/** Har chat ka apna parda, sirf is device par. */
function Wallpaper({ chat }: { chat: Chat }) {
  const wall = useApp((s) => s.walls[chat.id] ?? '');
  return (
    <section className="lines">
      <fieldset className="segments walls"><legend>Wallpaper</legend>
        {WALLPAPERS.map(([id, label]) => (
          <label key={id || 'none'} data-wall={id || undefined}><input type="radio" name="wall" checked={wall === id} onChange={() => setWallpaper(chat.id, id)} /><span>{label}</span></label>
        ))}
      </fieldset>
    </section>
  );
}

/** Apna rakha hua naam. Sirf mujhe, mere sab devices par. */
function Nickname({ person }: { person: Person }) {
  const [name, setName] = useState(person.realName ? person.name : '');
  const save = () => { if (name.trim() !== (person.realName ? person.name : '')) { setNickname(person.username, name); toast(name.trim() ? 'Nickname saved' : 'Nickname removed'); } };
  return (
    <section className="lines">
      <label className="forward-note">Nickname (only you see it, on all your devices)
        <input id="nickname" maxLength={40} dir="auto" autoComplete="off" placeholder={person.realName ?? person.name} value={name}
          onChange={(e) => setName(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      </label>
      {person.realName && <p className="hint privacy-note">Their own name: {person.realName}</p>}
    </section>
  );
}

/** Dost ki key sahi hone ki jaanch: number ya QR milao, phir "verified" ka nishan lagao. */
function Verify({ person }: { person: Person }) {
  const me = useMe();
  const groups = useMemo(() => safetyNumber(me, person), [me, person]);
  return (
    <details className="lines verify">
      <summary className="line"><Icon name="shield" /><span>Verify security code</span>{person.verified && <small className="verified-tag"><Icon name="lock" />Verified</small>}</summary>
      <p className="hint">Compare this code with the one on their phone, in person or on a call. If it is the same, no one is intercepting your messages.</p>
      <p id="safety" className="safety">{groups.map((g, i) => <span key={i}>{g}</span>)}</p>
      <div className="verify-qr"><QR text={groups.join('')} label="QR code of your security code with this contact" /></div>
      <p className="hint">The other person sees the same code. Only the two of you can match it.</p>
      {person.wasVerified && <p id="was-verified" className="hint verify-lost">You had verified this contact, but their key has changed. Compare the new code before you trust it.</p>}
      <div className="verify-buttons">
        {person.verified
          ? <Button id="unverify" className="quiet" onClick={() => setVerified(person, false)}>Remove verified mark</Button>
          : <Button id="verify" onClick={() => setVerified(person, true)} disabled={person.keyChanged}>The codes match: mark as verified</Button>}
      </div>
    </details>
  );
}

function Contact({ person, mute }: { person: Person; mute: ReactNode }) {
  const me = useMe();
  return (
    <>
      <Nickname person={person} />
      <section className="lines">{mute}</section>
      <Verify person={person} />
      <section className="lines">
        <Line icon="save" onClick={() => void exportChat(directId(me.username, person.username))}>Export chat</Line>
        <Line icon="bin" danger onClick={() => void clearChat(directId(me.username, person.username))}>Clear chat</Line>
        <Line icon="bin" danger onClick={() => void deleteChat(directId(me.username, person.username)).then((done) => { if (done) close(); })}>Delete chat</Line>
        <Line icon="minus" danger onClick={() => void removeContact(person)}>Remove contact</Line>
        <Line icon="block" danger onClick={() => void block(person)}>Block</Line>
        <Line icon="flag" danger onClick={() => set({ info: { view: 'report', person } })}>Report</Line>
        {me.isAdmin && <Line icon="bin" danger onClick={() => void removePerson(person).then((done) => { if (done) close(); })}>Remove from Enclave</Line>}
      </section>
    </>
  );
}

function Group({ chat, mute }: { chat: Chat; mute: ReactNode }) {
  const me = useMe();
  const people = useApp((s) => s.people);
  const owner = chat.owner === me.username;
  const edits = runsGroup(chat, me.username);
  const open = (who: Person) => {
    if (!who.friend) return set({ info: { view: 'person', person: who } });
    close();
    void openChat(directId(me.username, who.username));
  };
  return (
    <>
      <section className="lines">{mute}
        {edits && <Line icon="edit" onClick={() => set({ info: null, group: { chat: chat.id } })}>Edit name, photo or members</Line>}
      </section>
      {edits && <JoinRequests chat={chat} />}
      {edits && <GroupRules chat={chat} />}
      {edits && <GroupLink chat={chat} />}
      <section className="lines"><h3>Members</h3>
        {[...chat.members.keys()].map((u) => {
          const who = people.get(u);
          return (
            <div key={u} className="member-row">
              <Button className="person" disabled={!who} onClick={() => who && open(who)}>
                <Face username={u} />
                <span className="grow cut">{personName({ me, people }, u)}</span>
                {chat.owner === u ? <small>Owner</small> : chat.admins.includes(u) && <small>Admin</small>}
              </Button>
              {owner && u !== me.username && (
                <Button className="quiet small-act" onClick={() => void setAdmin(chat, u, !chat.admins.includes(u))}>{chat.admins.includes(u) ? 'Remove admin' : 'Make admin'}</Button>
              )}
            </div>
          );
        })}
      </section>
      <section className="lines">
        <Line icon="save" onClick={() => void exportChat(chat.id)}>Export chat</Line>
        <Line icon="bin" danger onClick={() => void clearChat(chat.id)}>Clear chat</Line>
        <Line icon={owner ? 'bin' : 'exit'} danger onClick={() => void leaveGroup(chat, owner)}>{owner ? 'Delete group' : 'Leave group'}</Line>
      </section>
    </>
  );
}

/** Link se aaye log: manzoori ya inkaar. */
function JoinRequests({ chat }: { chat: Chat }) {
  const me = useMe();
  const people = useApp((s) => s.people);
  if (!chat.asking.length) return null;
  return (
    <section id="join-requests" className="lines"><h3>Want to join</h3>
      {chat.asking.map((u) => (
        <div key={u} className="member-row">
          <PersonLine person={{ username: u, name: personName({ me, people }, u) }} />
          <Button className="primary small-act" disabled={!people.has(u)} onClick={() => void letIn(chat, u)}>Approve</Button>
          <Button className="quiet small-act" onClick={() => void keepOut(chat, u)}>Decline</Button>
        </div>
      ))}
    </section>
  );
}

/** Sirf admin bolen, aur dheema group. */
function GroupRules({ chat }: { chat: Chat }) {
  return (
    <section className="lines">
      <Button id="announce" className="line" role="switch" aria-checked={chat.announce} onClick={() => void setGroupRules(chat, { announce: !chat.announce })}>
        <Icon name="bell" /><span>Only admins can send messages</span><i className="switch" /></Button>
      <fieldset id="slow" className="segments"><legend>Slow mode</legend>
        {SLOW.map(([s, label]) => <label key={s}><input type="radio" name="slow" checked={chat.slow === s} onChange={() => void setGroupRules(chat, { slow: s })} /><span>{label}</span></label>)}
      </fieldset>
      <p className="hint privacy-note">With slow mode, members can send one message per chosen time. The owner and admins are not limited.</p>
    </section>
  );
}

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
    <section id="group-link" className="lines"><h3>Invite link</h3>
      {!link ? <Line icon="add" disabled={busy} onClick={() => void make()}>Create invite link</Line> : (
        <div className="invite-ready forward-note">
          <input readOnly aria-label="Group invite link" value={link} onFocus={(e) => e.currentTarget.select()} />
          <QR text={link} />
          <p className="hint">Anyone with the link can ask to join, for 7 days. You approve each person here.</p>
          <div className="row">
            <Button className="primary" onClick={() => void copy()}>Copy link</Button>
            <Button className="quiet danger" onClick={() => { void stopGroupLink(chat); setLink(''); }}>Turn off link</Button>
          </div>
        </div>
      )}
    </section>
  );
}

function Photos({ chat }: { chat: Chat }) {
  const photos = photosOf(chat).filter((i) => i.content!.file!.thumb).reverse().slice(0, 3);
  const use = useUsage((s) => s.chats?.find((c) => c.chat === chat.id));
  useEffect(() => { void loadUsage(); }, [chat.id]);
  return (
    <section className="lines">
      <Line id="library-open" icon="photo" note={use ? sizeText(use.bytes) : null} onClick={() => set({ info: { view: 'library', chat: chat.id } })}>Photos, files and links</Line>
      {photos.length > 0 && <div className="shots">{photos.map((i) => <Shot key={i.cid} item={i} />)}</div>}
    </section>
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

// ---------- log ----------
/** Kisi shakhs ke liye munasib buttons, us se taalluq ke hisaab se. */
export function PersonButtons({ person, relation, done }: { person: Stub; relation: Relation; done?: () => void }) {
  const go = (path: Parameters<typeof relate>[0]) => () => void relate(path, person.username).then((ok) => { if (ok) done?.(); });
  const quiet = (label: string, path: 'unlink') => <Button className="quiet" onClick={go(path)}>{label}</Button>;
  const main = (label: string, path: 'request' | 'accept') => <Button className="primary" onClick={go(path)}>{label}</Button>;
  return (
    <div className="row">
      {relation === 'none' && main('Send contact request', 'request')}
      {relation === 'sent' && quiet('Cancel request', 'unlink')}
      {relation === 'received' && <>{main('Accept', 'accept')}{quiet('Decline', 'unlink')}<Button className="quiet danger" onClick={() => void block(person)}>Block</Button></>}
      {relation === 'friends' && <Button className="primary" onClick={() => { set({ add: false, info: null }); void openChat(directId(get().me!.username, person.username)); }}>Open chat</Button>}
      {relation === 'blocked' && quiet('Unblock', 'unlink')}
    </div>
  );
}

/** Group ka saathi jo contact nahi hai. */
function GroupMember({ person }: { person: Person }) {
  const relation = useApp((s) => relationOf(s, person.username));
  return (
    <Sheet title="Group member">
      <PersonLine person={person} />
      <PersonButtons person={person} relation={relation} />
      <div className="actions">
        {relation !== 'blocked' && <Line icon="block" danger onClick={() => void block(person)}>Block</Line>}
        <Line icon="flag" danger onClick={() => set({ info: { view: 'report', person } })}>Report</Line>
      </div>
    </Sheet>
  );
}

function Requests() {
  const { requests, sent } = useApp((s) => s.server);
  const done = () => { const { server } = get(); if (!server.requests.length && !server.sent.length) close(); };
  const part = (title: string, list: Stub[], relation: Relation) => list.length > 0 && (
    <><h3>{title}</h3>{list.map((p) => <div key={p.username} className="contact"><PersonLine person={p} /><PersonButtons person={p} relation={relation} done={done} /></div>)}</>
  );
  return (
    <Sheet title="Contact requests">
      {!requests.length && !sent.length && <p>No requests right now. When someone wants to add you, it appears here.</p>}
      {part('Received', requests, 'received')}{part('Sent', sent, 'sent')}
    </Sheet>
  );
}

/** Saare contacts, naam ke hisaab se. Naam yaad na ho to yahan se chat kholein, chahe chat mita di gayi ho. */
function Contacts() {
  const me = useMe();
  const people = useApp((s) => s.people);
  const [word, setWord] = useState('');
  const all = [...people.values()].filter((p) => p.friend).sort((a, b) => a.name.localeCompare(b.name));
  const w = word.trim().toLowerCase();
  const list = w ? all.filter((p) => p.name.toLowerCase().includes(w) || p.username.includes(w)) : all;
  const open = (username: string) => { close(); void openChat(directId(me.username, username)); };
  return (
    <Sheet title={`Contacts${all.length ? `, ${all.length}` : ''}`}>
      {all.length > 5 && <label className="forward-note">Find a contact <input id="contacts-find" type="search" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} /></label>}
      <div id="contacts-list" className="people contacts-all">
        {list.map((p) => (
          <Button key={p.username} className="person" onClick={() => open(p.username)}>
            <Face username={p.username} />
            <span className="row-main"><strong className="cut" dir="auto">{p.name}</strong><small>@{p.username}{p.online ? ' · online' : ''}</small></span>
          </Button>
        ))}
      </div>
      {!all.length && <p className="hint info-hint">No contacts yet. Close this and tap + to add someone.</p>}
      {all.length > 0 && !list.length && <p className="hint info-hint">No contact with that name.</p>}
    </Sheet>
  );
}

/** Kahan kahan login hai. Kisi aik se, ya apne ke ilawa sab se log out. */
function Devices() {
  const [list, setList] = useState<Device[] | null>(null);
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    api<{ devices: Device[] }>('devices').then((r) => setList(r.devices), (e: unknown) => setError(errorText(e)));
  };
  useEffect(load, []);
  const end = async (d: Device) => {
    if (!await ask(`Log out ${deviceName(d.device)}? It will need the password to come back.`, 'Log out')) return;
    try { await api('device-end', { id: d.id }); toast('Logged out'); load(); } catch (e) { toast(errorText(e)); }
  };
  const endOthers = async () => {
    if (!await ask('Log out every device except this one?', 'Log out all')) return;
    try { const { loggedOut } = await api<{ loggedOut: number }>('device-end', { others: true }); toast(`${loggedOut} ${loggedOut === 1 ? 'device' : 'devices'} logged out`); load(); } catch (e) { toast(errorText(e)); }
  };
  const others = list?.filter((d) => !d.current).length ?? 0;
  return (
    <Sheet title="Logged-in devices">
      <p className="hint devices-note">If you see a device you do not know, log it out and change your password.</p>
      {error && <div className="devices-note" role="status"><p className="hint">{error}</p><Button className="quiet" onClick={load}>Try again</Button></div>}
      {!list && !error && <LinesGhost />}
      {list && (
        <div id="devices" className="lines">
          {list.map((d) => (
            <div key={d.id} className="line device">
              <Icon name="grid" />
              <span className="row-main"><span className="cut">{deviceName(d.device)}{d.current && <small className="device-tag">This device</small>}</span><small className="cut">{d.created ? `Logged in ${whenText(d.created)}` : 'Logged in earlier'}</small></span>
              {!d.current && <Button className="quiet" onClick={() => void end(d)}>Log out</Button>}
            </div>
          ))}
        </div>
      )}
      {others > 0 && <div className="lines"><Line id="devices-others" icon="exit" danger onClick={() => void endOthers()}>Log out all other devices</Line></div>}
    </Sheet>
  );
}

function Blocked() {
  const blocked = useApp((s) => s.server.blocked);
  const done = () => { if (!get().server.blocked.length) close(); };
  return (
    <Sheet title="Blocked people">
      {blocked.map((p) => <div key={p.username} className="contact"><PersonLine person={p} /><PersonButtons person={p} relation="blocked" done={done} /></div>)}
    </Sheet>
  );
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
      <p>The admin sees what you write here, your username and theirs. The admin cannot see your messages.</p>
      <textarea className="reason" maxLength={500} dir="auto" aria-label="What happened?" placeholder="What happened?" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className="error" role="alert">{error}</p>
      <div className="row"><Button className="primary" onClick={() => void send()}>Send report</Button><Button className="quiet" onClick={close}>Cancel</Button></div>
    </Sheet>
  );
}

/** Kis chat mein. Sirf woh jin mein main likh sakta hoon. */
function ChatPicks({ onPick }: { onPick: (id: string) => void }) {
  const [list] = useState(() => { const s = get(); return chatList(s, 'all', '').filter((c) => !blockedBy(s, c) && !onlyAdmins(s, c)).map((c) => ({ id: c.id, title: titleOf(s, c), photo: photoOf(s, c) })); });
  const [find, setFind] = useState('');
  const word = find.trim().toLowerCase();
  const shown = word ? list.filter((c) => c.title.toLowerCase().includes(word)) : list;
  if (!list.length) return <p className="hint info-hint">You have no chats yet. Add a contact first.</p>;
  return (
    <>
      {list.length > 8 && <input id="pick-find" className="pick-find" type="search" dir="auto" autoComplete="off" placeholder="Search chats" aria-label="Search chats" value={find} onChange={(e) => setFind(e.target.value)} />}
      <div className="people">
        {shown.map((c) => (
          <Button key={c.id} className="person" onClick={() => onPick(c.id)}><Avatar photo={c.photo} seed={c.id} className="small" /><span className="cut">{c.title}</span></Button>
        ))}
        {!shown.length && <p className="hint info-hint">No chat with this name.</p>}
      </div>
    </>
  );
}
function Forward({ item }: { item: Item }) {
  const [note, setNote] = useState('');
  return (
    <Sheet title="Forward to">
      <label className="forward-note">Add a message (optional) <input id="forward-note" maxLength={2000} dir="auto" autoComplete="off" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <ChatPicks onPick={(id) => { close(); void forward(item, id).then(() => sendTextTo(id, note)); void openChat(id); }} />
    </Sheet>
  );
}
/** Doosri app se "Share": kya aaya hai, aur kahan jaye. Chunne par foran nahi jata, bhejne se pehle dekha ja sakta hai. */
function Share({ shared }: { shared: Shared }) {
  const { files, text } = shared;
  const photo = files.find((f) => f.type.startsWith('image/'));
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!photo) return;
    const made = URL.createObjectURL(photo);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  const kind = files.every((f) => f.type.startsWith('image/')) ? 'photo' : files.every((f) => f.type.startsWith('video/')) ? 'video' : 'file';
  return (
    <Sheet title="Share to">
      <div className="sharing">
        {url ? <img src={url} alt="" /> : <span className="tile-icon"><Icon name={!files.length ? 'link' : kind === 'video' ? 'video' : 'file'} /></span>}
        <span className="row-main">
          {files.length > 0 && <strong className="cut">{files.length > 1 ? `${files.length} ${kind}s` : kind === 'file' ? files[0]!.name : `1 ${kind}`}</strong>}
          {text && <span className="cut" dir="auto">{text}</span>}
          {!text && <span>{sizeText(files.reduce((n, f) => n + f.size, 0))}</span>}
        </span>
      </div>
      <ChatPicks onPick={(id) => { close(); void shareTo(id, shared); }} />
    </Sheet>
  );
}

// ---------- message ki maloomat: kis ne parha, kis tak pohancha ----------
function MessageInfo({ chatId, cid }: { chatId: string; cid: string }) {
  const me = useMe();
  const chat = useApp((s) => s.chats.get(chatId));
  const item = chat?.items.get(cid);
  const preview = useApp((s) => (item ? previewIn(s, chat, item.content) : ''));
  const people = useApp((s) => s.people);
  if (!chat || !item?.id) return <Sheet title="Message info"><p className="hint info-hint">This message is no longer in the chat.</p></Sheet>;
  const id = item.id;
  const others = [...chat.members.values()].filter((m) => m.username !== me.username);
  const groups: [string, typeof others][] = [
    ['Read by', others.filter((m) => m.read >= id)],
    ['Delivered to', others.filter((m) => m.read < id && m.delivered >= id)],
    ['Not delivered yet', others.filter((m) => m.delivered < id && m.read < id)],
  ];
  return (
    <Sheet title="Message info">
      <p className="info-preview cut" dir="auto">{preview}</p>
      <p className="hint info-hint">Sent {whenText(item.ts)}</p>
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <section key={title} className="lines"><h3>{title}</h3>
          {list.map((m) => <PersonLine key={m.username} person={{ username: m.username, name: personName({ me, people }, m.username) }} />)}
        </section>
      ))}
      {me.noReceipts && <p className="hint info-hint">You turned off read receipts, so you cannot see who read your messages.</p>}
    </Sheet>
  );
}

// ---------- purani likhai ----------
function EditHistory({ chatId, cid }: { chatId: string; cid: string }) {
  const item = useApp((s) => s.chats.get(chatId)?.items.get(cid));
  const [list, setList] = useState<{ ts: number; text: string }[] | null>(null);
  useEffect(() => { if (item?.id) loadEdits(item).then(setList, (e: unknown) => { toast(errorText(e)); setList([]); }); }, [item?.id]);
  if (!item) return <Sheet title="Edit history"><p className="hint info-hint">This message is no longer in the chat.</p></Sheet>;
  return (
    <Sheet title="Edit history">
      <section className="lines"><h3>Now</h3><p className="about" dir="auto">{item.content?.text}</p></section>
      {list === null && <LinesGhost count={2} />}
      {list && !list.length && <p className="hint info-hint">No earlier versions are kept for this message.</p>}
      {list && [...list].reverse().map((e) => (
        <section key={e.ts} className="lines"><h3>Before {whenText(e.ts)}</h3><p className="about" dir="auto">{e.text}</p></section>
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
              <Button className="star-open" disabled={!chat} onClick={() => { close(); void goToMessage(star.chat, cid); }}>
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

// ---------- admin ----------
interface AdminData {
  join: 'open' | 'invite'; users: number; maxUsers: number; online: number; storedMb: number; maxStorageMb: number;
  reports: (Stub & { id: number; reason: string; reporter: string; ts: number })[];
}
function Admin() {
  const me = useMe();
  const [data, setData] = useState<AdminData | null>(null);
  const load = () => api<AdminData>('admin').then(setData, (e: unknown) => { close(); toast(errorText(e)); });
  useEffect(() => { void load(); }, []);
  const setJoin = async (open: boolean) => {
    const join = open ? 'open' : 'invite';
    setData((d) => d && { ...d, join });
    try { await api('join-mode', { join }); await resync(); } catch (e) { void load(); toast(errorText(e)); }
  };
  const dismiss = async (id: number) => { try { await api('dismiss', { id }); await load(); } catch (e) { toast(errorText(e)); } };
  if (!data) return <Sheet title="Admin"><LinesGhost count={4} /></Sheet>;
  return (
    <Sheet title="Admin">
      <dl className="stats">
        <dt>Accounts</dt><dd>{data.users} of {data.maxUsers}</dd>
        <dt>Online now</dt><dd>{data.online}</dd>
        <dt>File storage</dt><dd>{data.storedMb} of {data.maxStorageMb} MB</dd>
      </dl>
      <label className="check"><input type="checkbox" checked={data.join === 'open'} onChange={(e) => void setJoin(e.target.checked)} />Anyone can create an account</label>
      <p className="hint">When this is off, new accounts need an invite link from you.</p>
      <h3>Reports</h3>
      {!data.reports.length && <p className="hint">No reports.</p>}
      {data.reports.map((r) => (
        <div key={r.id} className="contact">
          <PersonLine person={r} />
          <p dir="auto">{r.reason}</p>
          <small className="hint">Reported by @{r.reporter}, {whenText(r.ts)}</small>
          <div className="row">
            <Button className="quiet" onClick={() => void dismiss(r.id)}>Dismiss</Button>
            {r.username !== me.username && <Button className="quiet danger" onClick={() => void removePerson(r).then((done) => { if (done) void load(); })}>Delete account</Button>}
          </div>
        </div>
      ))}
    </Sheet>
  );
}
