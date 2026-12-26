import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { hasMouse, onPhone, toast } from '../lib/motion';
import { block, cancelReminder, clearChat, deleteChat, markUnread, REMIND, remindMe, replyPrivately, toggleHush, copyText, exportChat, leaveGroup, openCamera, phoneCamera, toggleArchive, hideMessages, pinMessage, replyTo, saveFile, startEdit, startPicking, toggleFront, toggleMute, toggleStar, copyMessageLink } from '../state/actions';
import { native } from '../lib/local';
import { react, removeMessage } from '../state/outbox';
import { openChat } from '../state/open';
import { blockedBy, contacts, named, onlyAdmins, peer, personName, reactionView } from '../state/select';
import { get, set, useApp, useMe, type Spot } from '../state/store';
import { Button, Face, Icon, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { EmojiPicker } from '../ui/EmojiPicker';
import type { Picks } from './Picks';

const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const close = () => set({ sheet: null });

/** Computer par menu wahin khulta hai jahan click hua; phone par neeche se aata hai. */
export function Menu({ picks }: { picks: Picks }) {
  const sheet = useApp((s) => s.sheet);
  const pop = !!sheet?.at && !onPhone() && hasMouse();
  const hushOn = useApp((s) => !!s.hush[s.current ?? '']);
  const groupOpen = useApp((s) => s.chats.get(s.current ?? '')?.kind === 'group');
  const placed = useRef<Spot | null>(null);
  useLayoutEffect(() => {
    if (!sheet) { placed.current = null; return; }
    const el = document.getElementById('sheet')!;
    // Usi menu mein "More" ya emoji khule: menu apni jagah rahe, bas screen se bahar na nikle.
    if (pop && placed.current === sheet.at) {
      el.style.left = `${Math.max(8, Math.min(el.offsetLeft, innerWidth - 8 - el.offsetWidth))}px`;
      el.style.top = `${Math.max(8, Math.min(el.offsetTop, innerHeight - 8 - el.offsetHeight))}px`;
      return;
    }
    placed.current = sheet.at;
    el.classList.toggle('pop', pop);
    el.style.left = el.style.top = '';
    if (pop && sheet.at) place(el, sheet.at, sheet.menu === 'new');
  }, [sheet, pop]);
  return (
    <Dialog id="sheet" className="sheet bottom" label={sheet?.menu === 'who' ? 'Reactions' : sheet?.menu === 'chat' ? 'Chat options' : sheet?.menu === 'new' ? 'New' : 'Message options'} open={!!sheet} onClose={close}>
      {sheet?.menu === 'message' && <MessageMenu chatId={sheet.chat} cid={sheet.cid} view={sheet.view} />}
      {sheet?.menu === 'who' && <WhoMenu chatId={sheet.chat} cid={sheet.cid} emoji={sheet.emoji} />}
      {sheet?.menu === 'chat' && <ChatMenu id={sheet.chat} inside={!!sheet.inside} />}
      {sheet?.menu === 'attach' && (
        <div className="actions">
          <Act icon="photo" onClick={() => picks.media()}>Photo or video</Act>
          <Act icon="camera" onClick={() => openCamera('chat')}>Camera</Act>
          {!native && matchMedia('(pointer: coarse)').matches && <Act icon="camera" onClick={() => phoneCamera('chat')}>Phone's camera app</Act>}
          <Act icon="file" onClick={() => picks.file()}>File</Act>
          <Act icon="mute" onClick={() => { const id = get().current; if (id) toggleHush(id); }}>{hushOn ? 'Send with sound again' : 'Send without sound'}</Act>
          <Act icon="dice" onClick={() => set({ gameMaker: get().current })}>Game</Act>
          {groupOpen && <Act icon="poll" onClick={() => set({ poll: get().current })}>Poll</Act>}
          <Act icon="clock" onClick={() => set({ schedule: get().current })}>Schedule a message</Act>
        </div>
      )}
      {sheet?.menu === 'new' && <NewMenu />}
      {!pop && <div className="actions"><Act icon="close" onClick={() => {}}>Close</Act></div>}
    </Dialog>
  );
}
/** left: menu button ke daayein kinare se baayein khule. */
function place(el: HTMLElement, at: Spot, left = false) {
  const { offsetWidth: w, offsetHeight: h } = el;
  const [right, under] = [left || at.x + w + 8 > innerWidth, at.y + h + 8 > innerHeight];
  el.style.left = `${Math.max(8, right ? at.x - w : at.x)}px`;
  el.style.top = `${Math.max(8, under ? Math.min(at.y - 8, innerHeight - 8) - h : at.y)}px`;
  el.style.transformOrigin = `${right ? '100%' : '0'} ${under ? '100%' : '0'}`;
}
const Act = ({ icon, danger, count = 0, onClick, children, ...rest }: { id?: string; icon: IconName; danger?: boolean; count?: number; onClick(): void; children: string }) => (
  <Button {...rest} className={danger ? 'danger' : ''} onClick={() => {
    flushSync(close); // pehle band, taake focus agle kaam ko mile
    onClick();
  }}><Icon name={icon} />{children}{count > 0 && <b className="badge">{count}</b>}</Button>
);

/** Neeche wala +. Koi intezar mein ho to darkhwastein sab se upar. */
function NewMenu() {
  const waiting = useApp((s) => s.server.requests.length);
  const newGroup = () => {
    if (contacts(get()).length) return set({ group: { chat: null } });
    set({ add: true });
    setTimeout(() => toast('Add a contact first, then you can start a group.')); // dialog khulne ke baad, us ke upar
  };
  const requests = <Act id="requests" icon="inbox" count={waiting} onClick={() => set({ info: { view: 'requests' } })}>Contact requests</Act>;
  return (
    <div className="actions new-menu">
      {waiting > 0 && requests}
      <Act id="add" icon="add" onClick={() => set({ add: true })}>Add contact</Act>
      <Act id="new-group" icon="group" onClick={newGroup}>New group</Act>
      <Act id="contacts-open" icon="book" onClick={() => set({ info: { view: 'contacts' } })}>Contacts</Act>
      {!waiting && requests}
    </div>
  );
}

/** Chat ke kaam. Chat ke andar ⋮ se khule to us chat ke apne kaam bhi (talash, chunna, baad mein bhejna). */
function ChatMenu({ id, inside }: { id: string; inside: boolean }) {
  const me = useMe();
  const chat = useApp((s) => s.chats.get(id));
  const first = useApp((s) => !!s.front[id]);
  const quiet = useApp((s) => !!s.muted[id]);
  const stored = useApp((s) => !!s.archived[id]);
  const markedOn = useApp((s) => !!s.marked[id]);
  const person = useApp((s) => (chat ? peer(s, chat) : undefined));
  const locked = useApp((s) => !chat || !!blockedBy(s, chat));
  if (!chat) return null;
  const info = () => set({ info: { view: 'chat', chat: id } });
  const owner = chat.owner === me.username;
  return (
    <div className="actions">
      {!inside && <Act icon="forward" onClick={() => void openChat(id)}>Open</Act>}
      {inside && <Act icon="eye" onClick={info}>{chat.kind === 'group' ? 'Group info' : 'Contact info'}</Act>}
      {inside && <Act icon="photo" onClick={() => set({ info: { view: 'library', chat: id, root: true } })}>Photos, files and links</Act>}
      {inside && <Act icon="search" onClick={() => document.getElementById('seek-open')?.click()}>Search</Act>}
      {inside && <Act icon="one" onClick={() => set({ picked: { chat: id, cids: new Set() } })}>Select messages</Act>}
      {inside && !locked && <Act icon="clock" onClick={() => set({ schedule: id })}>Schedule a message</Act>}
      {inside && <Act icon="clock" onClick={info}>Disappearing messages</Act>}
      <Act icon="pin" onClick={() => toggleFront(id)}>{first ? 'Remove from front' : 'Keep at the front'}</Act>
      <Act icon="folder" onClick={() => set(Object.keys(get().folders).length ? { filing: id } : { folder: { id: null, chat: id } })}>Add to folder</Act>
      <Act icon="one" onClick={() => markUnread(id)}>{markedOn ? 'Mark as read' : 'Mark as unread'}</Act>
      <Act icon="inbox" onClick={() => toggleArchive(id)}>{stored ? 'Unarchive chat' : 'Archive chat'}</Act>
      <Act icon="mute" onClick={() => toggleMute(id)}>{quiet ? 'Turn notifications on' : 'Mute notifications'}</Act>
      {!inside && <Act icon="eye" onClick={info}>{chat.kind === 'group' ? 'Group info' : 'Contact info'}</Act>}
      <Act icon="save" onClick={() => void exportChat(id)}>Export chat</Act>
      <Act icon="bin" danger onClick={() => void clearChat(id)}>Clear chat</Act>
      {chat.kind === 'direct' && <Act icon="bin" danger onClick={() => void deleteChat(id)}>Delete chat</Act>}
      {chat.kind === 'group' && <Act icon={owner ? 'bin' : 'exit'} danger onClick={() => void leaveGroup(chat, owner)}>{owner ? 'Delete group' : 'Leave group'}</Act>}
      {inside && person && <Act icon="block" danger onClick={() => void block(person)}>Block</Act>}
    </div>
  );
}

/** Kis ne kya reaction diya. Jis emoji ko dabaya us wale upar. Apna yahin se hatta hai. */
function WhoMenu({ chatId, cid, emoji }: { chatId: string; cid: string; emoji: string }) {
  const me = useMe();
  const people = useApp((s) => s.people);
  const item = useApp((s) => s.chats.get(chatId)?.items.get(cid));
  const locked = useApp((s) => { const c = s.chats.get(chatId); return !c || !!blockedBy(s, c); });
  const [pick, setPick] = useState<string | null>(null); // null: sab
  const list = item?.reactions ?? [];
  const none = !list.length;
  useEffect(() => { if (none) close(); }, [none]); // aakhri bhi hat gaya
  if (!item || none) return null;
  const { kinds, chosen, people: shown } = reactionView(list, me.username, pick);
  const own = list.find((r) => r.from === me.username)?.emoji;
  const usable = !!item.content && !item.content.deleted && !!item.id && !locked;
  const give = (e: string) => { close(); void react(item, e); };
  return (
    <>
      {usable && <div className="quick" role="group" aria-label="React">{QUICK.map((e) => <Button key={e} className={own === e ? 'own' : ''} aria-label={`React with ${e}`} aria-pressed={own === e} onClick={() => give(e)}>{e}</Button>)}</div>}
      {kinds.length > 1 && <div id="reaction-tabs" className="filters reaction-tabs" role="group" aria-label="Filter reactions">
        <Button aria-pressed={!chosen} onClick={() => setPick(null)}>All {list.length}</Button>
        {kinds.map((k) => <Button key={k.emoji} aria-pressed={chosen === k.emoji} aria-label={`${k.emoji}, ${k.count}`} onClick={() => setPick(k.emoji)}>{k.emoji} {k.count}</Button>)}
      </div>}
      <ul className="who-list">{shown.sort((a, b) => Number(b.emoji === emoji) - Number(a.emoji === emoji)).map((r) => {
        const mine = r.from === me.username;
        const row = <><Face username={r.from} /><strong className="cut" dir="auto">{mine ? 'You' : personName({ me, people }, r.from)}</strong>{mine && usable && <small>Remove</small>}<span className="who-emoji">{r.emoji}</span></>;
        return <li key={r.from}>{mine && usable ? <Button id="who-remove" onClick={() => give(r.emoji)}>{row}</Button> : <div>{row}</div>}</li>;
      })}</ul>
    </>
  );
}

/** Upar reactions, phir roz ke chaar kaam, baqi sab "More" mein. */
function MessageMenu({ chatId, cid, view }: { chatId: string; cid: string; view?: 'more' | 'delete' | 'react' }) {
  const me = useMe();
  const item = useApp((s) => s.chats.get(chatId)?.items.get(cid));
  const starred = useApp((s) => !!s.stars[cid]);
  const reminded = useApp((s) => !!s.reminders[cid]);
  const [later, setLater] = useState(false);
  const inGroup = useApp((s) => s.chats.get(chatId)?.kind === 'group');
  const friend = useApp((s) => !!item && !!s.people.get(item.from)?.friend);
  const isPinned = useApp((s) => !!item?.id && !!s.chats.get(chatId)?.pinned.some((p) => p.id === item.id));
  const locked = useApp((s) => { const c = s.chats.get(chatId); return !c || !!blockedBy(s, c); });
  const quiet = useApp((s) => { const c = s.chats.get(chatId); return !!c && onlyAdmins(s, c); });
  const rest = useRef<HTMLDivElement>(null);
  useEffect(() => { if (view === 'more' || view === 'delete') rest.current?.querySelector('button')?.focus(); }, [view]); // dabaya hua button ab nahi raha
  if (!item) return null;
  const c = item.content;
  const mine = item.from === me.username;
  const gone = !!c?.deleted;
  const usable = c && !gone && item.id && !locked;
  const own = item.reactions.find((r) => r.from === me.username)?.emoji;
  const show = (to: typeof view) => set((s) => (s.sheet?.menu === 'message' ? { sheet: { ...s.sheet, view: to } } : s));
  const pick = (e: string) => { close(); void react(item, e); };
  if (view === 'react' && usable) return <div className="react-any"><EmojiPicker onPick={pick} /></div>;

  const forAll = mine && !gone && (item.id || item.failed || !item.blob); // jo abhi internet ke intezar mein hai woh bhi; file ko rokne ka apna button hai
  if (view === 'delete') {
    return (
      <div ref={rest} className="actions">
        <h3>Delete message</h3>
        <Act icon="bin" danger onClick={() => void hideMessages(chatId, [item])}>Delete for me</Act>
        <Act icon="bin" danger onClick={() => void removeMessage(item)}>Delete for everyone</Act>
      </div>
    );
  }
  const file = c?.file?.id && !c.once ? c.file : null;
  const quick = own && !QUICK.includes(own) ? [own, ...QUICK.slice(0, -1)] : QUICK; // apna reaction hamesha samne, taake hat sake
  const more = (
    <>
      {usable && inGroup && !mine && friend && <Act icon="reply" onClick={() => void replyPrivately(item)}>Reply privately</Act>}
      {file && c?.text && <Act icon="save" onClick={() => void saveFile(file)}>Save</Act>}
      {(starred || (c && !gone && item.id && !c.once && !c.game)) && <Act icon="star" onClick={() => toggleStar(item)}>{starred ? 'Unstar message' : 'Star message'}</Act>}
      {usable && !quiet && <Act icon="pin" onClick={() => void pinMessage(item, !isPinned)}>{isPinned ? 'Unpin message' : 'Pin message'}</Act>}
      {item.id && <Act icon="one" onClick={() => startPicking(item)}>Select</Act>}
      {item.id && !gone && <Act icon="copy" onClick={() => void copyMessageLink(chatId, cid)}>Copy message link</Act>}
      {mine && !gone && item.id && <Act icon="eye" onClick={() => set({ info: { view: 'message', chat: chatId, cid } })}>Message info</Act>}
      {item.edited && item.id && <Act icon="edit" onClick={() => set({ info: { view: 'edits', chat: chatId, cid } })}>Edit history</Act>}
      {item.id && !gone && (reminded ? <Act icon="bell" onClick={() => cancelReminder(cid)}>Cancel reminder</Act>
        : <Button className="" onClick={() => { setLater(!later); show('more'); }} aria-expanded={later}><Icon name="bell" />Remind me</Button>)}
      {later && !reminded && (
        <div className="remind-choices">
          {REMIND.map(([ms, label]) => <Act key={ms} icon="clock" onClick={() => remindMe(item, ms)}>{label}</Act>)}
          <Act icon="clock" onClick={() => remindMe(item, 'tomorrow')}>Tomorrow at 9:00</Act>
        </div>
      )}
    </>
  );
  return (
    <>
      {usable && (
        <div className="quick">
          {quick.map((e) => <Button key={e} className={own === e ? 'own' : ''} aria-pressed={own === e} onClick={() => pick(e)}>{e}</Button>)}
          <Button id="react-more" className="react-more" aria-label="More reactions" title="More reactions" onClick={() => show('react')}><Icon name="close" /></Button>
        </div>
      )}
      <div className="tiles">
        {usable && <Act icon="reply" onClick={() => replyTo(item)}>Reply</Act>}
        {c?.text && !c.game ? <Act icon="copy" onClick={() => void copyText(named(get(), get().chats.get(chatId), c.text))}>Copy</Act>
          : file && <Act icon="save" onClick={() => void saveFile(file)}>Save</Act>}
        {usable && !c.once && !c.game && <Act icon="forward" onClick={() => set({ info: { view: 'forward', item } })}>Forward</Act>}
        {item.id && forAll ? <Button className="danger" onClick={() => show('delete')}><Icon name="bin" />Delete</Button>
          : (item.id || forAll) && <Act icon="bin" danger onClick={() => void (item.id ? hideMessages(chatId, [item]) : removeMessage(item))}>Delete</Act>}
      </div>
      <div className="actions">
        {usable && mine && c.kind === 'text' && <Act icon="edit" onClick={() => startEdit(item)}>Edit</Act>}
        {item.id && view !== 'more' && <Button id="message-more" aria-expanded={false} onClick={() => show('more')}><Icon name="dots" />More</Button>}
      </div>
      {view === 'more' && <div ref={rest} className="actions">{more}</div>}
    </>
  );
}
