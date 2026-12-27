// Contact shamil karna aur group banana.
import { useRef, useState } from 'react';
import { codeFrom, isUsername } from '../lib/format';
import { native } from '../lib/local';
import { toast } from '../lib/motion';
import { api, errorText, failure } from '../lib/net';
import type { Chat, Stub } from '../types';
import { acceptInvite, choosePhoto, editGroup, saveGroup, type GroupForm } from '../state/actions';
import { directId, relationOf } from '../state/select';
import { set, useApp, useMe } from '../state/store';
import { Avatar, Button, Doing, Icon, PersonLine } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';
import { QR } from '../ui/QR';
import { PersonButtons } from './Info';

export function AddContact() {
  const open = useApp((s) => s.add);
  return <Dialog id="add-dialog" className="bottom" labelledby="add-title" open={open} onClose={() => set({ add: false })}>{open && <Add />}</Dialog>;
}
function Add() {
  const me = useMe();
  const canInvite = useApp((s) => s.server.canInvite);
  const [found, setFound] = useState<Stub | null>(null);
  const relation = useApp((s) => (found ? relationOf(s, found.username) : 'none'));
  const { busy, error, onSubmit } = useForm(async ({ who = '' }) => {
    setFound(null);
    if (who.includes('invite=')) return acceptInvite(codeFrom(who), false);
    const username = who.trim().toLowerCase().replace(/^@/, '');
    if (username === me.username) throw failure('local', 'That is your own username.');
    if (!isUsername(username)) throw failure('bad_username');
    setFound(await api<Stub>('find', { username }));
  });
  return (
    <>
      <form id="find-form" noValidate onSubmit={onSubmit}>
        <header className="dialog-head"><h2 id="add-title">Add contact</h2>
          <Button className="icon" aria-label="Close" data-close onClick={() => set({ add: false })}><Icon name="close" /></Button></header>
        <label>Username or invite link <input name="who" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="For example: sara_k" /></label>
        {error}
        <div className="row"><button className="primary" disabled={busy}>{busy ? <Doing>Searching</Doing> : 'Find'}</button></div>
      </form>
      <div id="found" className="found" role="status">{found && <><PersonLine person={found} /><PersonButtons person={found} relation={relation} /></>}</div>
      <p id="own-username" className="hint">Your username is @{me.username}. Others can add you with it.</p>
      {canInvite && <Invite />}
    </>
  );
}
function Invite() {
  const [made, setMade] = useState<{ link: string; days: number } | null>(null);
  const [label, setLabel] = useState(native ? 'Share link' : 'Copy link');
  const input = useRef<HTMLInputElement>(null);
  const make = async () => {
    try {
      const { code, days } = await api<{ code: string; days: number }>('invite', {});
      setMade({ link: `${location.origin}/#invite=${code}`, days });
    } catch (e) { toast(errorText(e)); }
  };
  const copy = async (link: string) => {
    if (native) return native.share(link);
    input.current!.select();
    try {
      await navigator.clipboard.writeText(link);
      setLabel('Copied');
    } catch { setLabel('Link selected, copy it manually'); }
  };
  return (
    <div id="invite-part" className="settings-more">
      <div><strong>Not on Enclave yet?</strong><p className="hint">Send them a link. When they open it, you become contacts right away.</p></div>
      {!made ? <Button id="invite" className="quiet" onClick={() => void make()}>Create invite link</Button> : (
        <div id="invite-ready" className="invite-ready">
          <input id="invite-link" ref={input} readOnly aria-label="Invite link" value={made.link} />
          <QR text={made.link} label="QR code for your invite link" />
          <p className="hint">Show this to a friend: their phone camera opens the link.</p>
          <p className="hint">For one person only. It expires after one use, or in <span id="invite-days">{made.days}</span> days.</p>
          <Button id="copy" className="primary" onClick={() => void copy(made.link)}>{label}</Button>
        </div>
      )}
    </div>
  );
}

export function GroupEditor() {
  const group = useApp((s) => s.group);
  const chat = useApp((s) => (s.group?.chat ? s.chats.get(s.group.chat) ?? null : null));
  return <Dialog id="group" className="bottom" labelledby="group-title" open={!!group} onClose={() => set({ group: null })}>{group && <Edit chat={chat} />}</Dialog>;
}
function Edit({ chat }: { chat: Chat | null }) {
  const me = useMe();
  const people = useApp((s) => s.people);
  const [was] = useState<GroupForm>(() => ({ name: chat?.title ?? '', photo: chat?.photo ?? null, about: chat?.about ?? '', members: new Set([...chat?.members.keys() ?? []].filter((u) => u !== me.username)) }));
  const [name, setName] = useState(was.name);
  const [photo, setPhoto] = useState(was.photo);
  const [about, setAbout] = useState(was.about);
  const [members, setMembers] = useState(was.members);
  const { busy, error, onSubmit } = useForm(async () => {
    if (chat) await editGroup(chat.id, was, { name: name.trim(), photo, about: about.trim(), members });
    else await saveGroup(null, name.trim(), photo, [...members].filter((u) => people.has(u)), undefined, about.trim());
    set({ group: null });
  });
  const toggle = (u: string) => setMembers((was) => { const now = new Set(was); if (!now.delete(u)) now.add(u); return now; });
  const choices = [...people.values()].filter((p) => !p.keyChanged && (p.friend || chat?.members.has(p.username)));
  return (
    <form id="group-form" noValidate onSubmit={onSubmit}>
      <h2 id="group-title">{chat ? 'Edit group' : 'New group'}</h2>
      <div className="photo-row">
        <Button id="group-photo" className="photo-pick" aria-label="Choose a group photo" onClick={() => choosePhoto(setPhoto)}><Avatar photo={photo} seed={chat?.id ?? 'group'} group /></Button>
        <label>Group name <input name="name" maxLength={40} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></label>
      </div>
      <label>Description <textarea name="about" rows={2} maxLength={300} dir="auto" placeholder="What is this group about? (optional)" value={about} onChange={(e) => setAbout(e.target.value)} /></label>
      <fieldset><legend>{members.size ? `Members, ${members.size} chosen` : 'Choose members'}</legend>
        <div id="group-people" className="people picks">
          {choices.map((p) => (
            <label key={p.username} className="pick">
              <Avatar photo={p.photo} seed={directId(me.username, p.username)} face={p.username} asleep={!members.has(p.username)} className={members.has(p.username) ? 'online' : ''} /><span className="cut">{p.name}</span>
              <input type="checkbox" name="member" value={p.username} checked={members.has(p.username)} onChange={() => toggle(p.username)} />
            </label>
          ))}
        </div>
      </fieldset>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? <Doing>Saving</Doing> : 'Save'}</button><Button className="quiet" data-close onClick={() => set({ group: null })}>Cancel</Button></div>
    </form>
  );
}
