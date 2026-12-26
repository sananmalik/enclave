// Chat folders: Family, Uni, Work. Sirf is device par; server ko in ka pata nahi chalta.
import { useState } from 'react';
import { ask, get, set, useApp } from '../state/store';
import { failure } from '../lib/net';
import { MAX_FOLDERS, dropFolder, saveFolder, toggleInFolder } from '../state/actions';
import { chatList, folderList, peer, photoOf, titleOf } from '../state/select';
import type { Chat } from '../types';
import { Avatar, Button, Icon } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';

const IDEAS = ['Family', 'Uni', 'Work', 'Friends'];
const closeEditor = () => set({ folder: null });
const closePicker = () => set({ filing: null });

/** Naya folder, ya purane ka naam aur chats. */
export function FolderEditor() {
  const open = useApp((s) => s.folder);
  return (
    <Dialog id="folder-dialog" className="bottom" labelledby="folder-title" open={!!open} onClose={closeEditor}>
      {open && <FolderForm id={open.id} first={open.chat} />}
    </Dialog>
  );
}
function FolderForm({ id, first }: { id: string | null; first?: string }) {
  const [old] = useState(() => (id ? get().folders[id] : undefined));
  const [name, setName] = useState(old?.name ?? '');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(old?.chats ?? (first ? [first] : [])));
  const [rooms] = useState(() => chatList(get(), 'all', '')); // chunte waqt tarteeb na badle
  const folders = useApp((s) => s.folders);
  const taken = folderList(folders).map(([, f]) => f.name);
  const { busy, error, onSubmit } = useForm(async () => {
    if (!name.trim()) throw failure('local', 'Enter a folder name.');
    saveFolder(id, name.trim(), [...chosen]);
    closeEditor();
  });
  const flip = (chat: string) => setChosen((was) => { const now = new Set(was); if (!now.delete(chat)) now.add(chat); return now; });
  const remove = async () => {
    if (id && await ask(`Delete the folder “${old?.name ?? ''}”? The chats in it stay where they are.`, 'Delete folder')) { dropFolder(id); closeEditor(); }
  };
  return (
    <form id="folder-form" className="poll-form" noValidate onSubmit={onSubmit}>
      <h2 id="folder-title">{id ? 'Edit folder' : 'New folder'}</h2>
      <label>Name <input name="name" maxLength={24} dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {!id && (
        <div className="ideas">{IDEAS.filter((i) => !taken.includes(i)).map((i) => <Button key={i} aria-pressed={name === i} onClick={() => setName(i)}>{i}</Button>)}</div>
      )}
      <fieldset className="people folder-chats"><legend>Chats</legend>
        {rooms.map((c) => <Room key={c.id} chat={c} on={chosen.has(c.id)} onFlip={() => flip(c.id)} />)}
        {!rooms.length && <p className="hint">You have no chats yet.</p>}
      </fieldset>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{id ? 'Save' : 'Create folder'}</button>
        {id ? <Button className="quiet danger" onClick={() => void remove()}>Delete folder</Button> : <Button className="quiet" onClick={closeEditor}>Cancel</Button>}</div>
    </form>
  );
}
function Room({ chat, on, onFlip }: { chat: Chat; on: boolean; onFlip(): void }) {
  const title = useApp((s) => titleOf(s, chat));
  const photo = useApp((s) => photoOf(s, chat));
  const face = useApp((s) => peer(s, chat)?.username);
  return (
    <label className="person">
      <Avatar photo={photo} seed={chat.id} face={face} group={chat.kind === 'group'} className="small" />
      <span className="row-main"><strong className="cut" dir="auto">{title}</strong></span>
      <input type="checkbox" checked={on} onChange={onFlip} />
    </label>
  );
}

/** Ek chat kin folders mein ho: chat ke menu se khulta hai. */
export function FolderPicker() {
  const chat = useApp((s) => s.filing);
  return (
    <Dialog id="filing-dialog" className="bottom" labelledby="filing-title" open={!!chat} onClose={closePicker}>
      {chat && <Filing chat={chat} />}
    </Dialog>
  );
}
function Filing({ chat }: { chat: string }) {
  const folders = useApp((s) => s.folders);
  const list = folderList(folders);
  return (
    <div className="poll-form">
      <h2 id="filing-title">Folders</h2>
      <div className="people">
        {list.map(([id, f]) => (
          <label key={id} className="person"><Icon name="folder" /><span className="row-main"><strong className="cut" dir="auto">{f.name}</strong></span>
            <input type="checkbox" checked={f.chats.includes(chat)} onChange={() => toggleInFolder(id, chat)} /></label>
        ))}
      </div>
      <p className="hint">Only you can see your folders. They are the same on all your devices.</p>
      <div className="row"><Button className="primary" onClick={closePicker}>Done</Button>
        {list.length < MAX_FOLDERS && <Button className="quiet" onClick={() => { closePicker(); set({ folder: { id: null, chat } }); }}>New folder</Button>}</div>
    </div>
  );
}
