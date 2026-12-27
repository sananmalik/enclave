// Message aage bhejna: kin chats mein, aur sath kya likhna hai. Doosri app se "Share" bhi yahin se chat chunta hai.
import { useEffect, useState } from 'react';
import { clock, shortNames, sizeText } from '../lib/format';
import { photoUrl } from '../lib/media';
import { toast } from '../lib/motion';
import type { Item } from '../types';
import { openChat } from '../state/open';
import { forward, sendTextTo } from '../state/outbox';
import { blockedBy, chatList, directId, faceOf, isAsleep, isOwn, onlyAdmins, photoOf, previewIn, titleOf } from '../state/select';
import { shareTo, type Shared } from '../state/share';
import { get, set, useApp, useMe } from '../state/store';
import { Button, Icon } from '../ui/basics';
import { Faces, Field, Head, type Friend } from '../ui/Win';

const close = () => set({ info: null });
const MOST = 10; // aik dafa mein itni chats: is se zyada par server bhejna rok sakta hai

/** Kis chat mein. Sirf woh jin mein main likh sakta hoon. Sab se upar apni chat. */
function ChatPicks({ chosen, onPick }: { chosen?: ReadonlySet<string>; onPick: (id: string) => void }) {
  const me = useMe();
  const [list] = useState<Friend[]>(() => { // chunte waqt tarteeb na badle
    const s = get();
    const rooms = chatList(s, 'all', '').filter((c) => !isOwn(c.id) && !blockedBy(s, c) && !onlyAdmins(s, c));
    const names = shortNames(rooms.map((c) => ({ name: titleOf(s, c), person: c.kind === 'direct' })));
    return [{ id: directId(me.username, me.username), name: 'You', label: 'You', seed: me.username, photo: me.photo, face: me.username },
      ...rooms.map((c, i) => ({ id: c.id, name: titleOf(s, c), label: names[i]!, seed: c.id, photo: photoOf(s, c), face: faceOf(s, c), group: c.kind === 'group', asleep: isAsleep(s, c) }))];
  });
  const [find, setFind] = useState('');
  const word = find.trim().toLowerCase();
  const shown = word ? list.filter((c, i) => c.name.toLowerCase().includes(word) || (!i && (me.name.toLowerCase().includes(word) || 'yourself'.startsWith(word)))) : list;
  return (
    <>
      {list.length > 8 && <Field id="pick-find" type="search" icon="search" placeholder="Search chats" aria-label="Search chats" value={find} onChange={(e) => setFind(e.target.value)} />}
      <Faces id="pick-list" name="Chats" list={shown} chosen={chosen} onPick={onPick} />
      {!shown.length && <p className="hint">No chat with this name.</p>}
    </>
  );
}

/** Message ka namoona, us ke kamre ke rang mein. */
export function Sample({ item }: { item: Item }) {
  const text = useApp((s) => previewIn(s, s.chats.get(item.chat), item.content));
  const thumb = item.content?.file?.thumb;
  return <div className="w-bub" dir="auto"><span>{thumb && <img src={photoUrl(thumb)} alt="" />}<span>{text}</span></span><small>{clock(item.ts)}</small></div>;
}

export function Forward({ item }: { item: Item }) {
  const [note, setNote] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const flip = (id: string) => {
    if (!chosen.has(id) && chosen.size >= MOST) return toast(`You can send to ${MOST} chats at a time.`);
    const now = new Set(chosen);
    if (!now.delete(id)) now.add(id);
    setChosen(now);
  };
  const send = async () => {
    const to = [...chosen];
    if (!to.length) return;
    close();
    if (to.length === 1) void openChat(to[0]!);
    let sent = 0;
    for (const id of to) if (await forward(item, id)) { sent++; sendTextTo(id, note); } // aik ke baad aik: file har chat ke liye alag lock hoti hai
    if (sent > 1) toast(`Sent to ${sent} chats`);
  };
  return (
    <>
      <Head id="info-title" title="Forward to" onClose={close} />
      <Sample item={item} />
      <ChatPicks chosen={chosen} onPick={flip} />
      <div className="w-foot"><Field id="forward-note" maxLength={2000} placeholder="Add a message" aria-label="Add a message" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send(); }}
        end={<Button id="forward-send" className="w-do" disabled={!chosen.size} onClick={() => void send()}><Icon name="send" />{chosen.size > 1 ? `Send to ${chosen.size}` : 'Send'}</Button>} /></div>
    </>
  );
}

/** Doosri app se "Share": kya aaya hai, aur kahan jaye. Chunne par foran nahi jata, bhejne se pehle dekha ja sakta hai. */
export function Share({ shared }: { shared: Shared }) {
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
    <>
      <Head id="info-title" title="Share to" onClose={close} />
      <div className="sharing">
        {url ? <img src={url} alt="" /> : <span className="tile-icon"><Icon name={!files.length ? 'link' : kind === 'video' ? 'video' : 'file'} /></span>}
        <span className="row-main">
          {files.length > 0 && <strong className="cut">{files.length > 1 ? `${files.length} ${kind}s` : kind === 'file' ? files[0]!.name : `1 ${kind}`}</strong>}
          {text && <span className="cut" dir="auto">{text}</span>}
          {!text && <span>{sizeText(files.reduce((n, f) => n + f.size, 0))}</span>}
        </span>
      </div>
      <ChatPicks onPick={(id) => { close(); void shareTo(id, shared); }} />
    </>
  );
}
