// Contact shamil karna aur group banana.
import { useRef, useState } from 'react';
import { codeFrom, isUsername, shortNames } from '../lib/format';
import { native } from '../lib/local';
import { toast } from '../lib/motion';
import { api, errorText, failure } from '../lib/net';
import type { Chat, Stub } from '../types';
import { acceptInvite, choosePhoto, editGroup, saveGroup, type GroupForm } from '../state/actions';
import { directId, relationOf } from '../state/select';
import { set, useApp, useMe } from '../state/store';
import { Avatar, Button, Doing, Icon } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';
import { QR } from '../ui/QR';
import { Box, Faces, Field, Head, Title } from '../ui/Win';
import { PersonRow } from './Info';

export function AddContact() {
  const open = useApp((s) => s.add);
  return <Dialog id="add-dialog" className="win bottom" labelledby="add-title" open={open} onClose={() => set({ add: false })}>{open && <Add />}</Dialog>;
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
      <Head id="add-title" title="Add contact" onClose={() => set({ add: false })} />
      <form id="find-form" noValidate onSubmit={onSubmit}>
        <label className="w-label" htmlFor="who">Their username</label>
        <Field id="who" name="who" icon="at" dir="ltr" autoCapitalize="none" spellCheck={false} placeholder="sara_k, or an invite link" end={<button className="w-do" disabled={busy}>{busy ? <Doing>Searching</Doing> : 'Find'}</button>} />
        {error}
      </form>
      <div id="found" className="found" role="status">{found && <Box><PersonRow person={found} relation={relation} /></Box>}</div>
      {canInvite && <Invite />}
      <p id="own-username" className="hint w-low">Your username is <b>@{me.username}</b>. Others can add you with it.</p>
    </>
  );
}
function Invite() {
  const me = useMe();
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
    } catch { setLabel('Copy it by hand'); }
  };
  return (
    <div id="invite-part" className="w-invite">
      {!made && <Avatar photo={me.photo} seed={me.username} />}
      <div><strong>Not on Enclave yet?</strong><p>Send them a link. When they open it, you become contacts right away.</p>
        {!made && <Button id="invite" className="set-main" onClick={() => void make()}><Icon name="link" />Create a link</Button>}</div>
      {made && (
        <div id="invite-ready" className="w-ready">
          <QR text={made.link} label="QR code for your invite link" />
          <Field id="invite-link" ref={input} readOnly dir="ltr" aria-label="Invite link" value={made.link} end={<Button id="copy" className="w-do" onClick={() => void copy(made.link)}>{label}</Button>} />
          <p>For one person only. It expires after one use, or in <span id="invite-days">{made.days}</span> days. A phone camera can open the code.</p>
        </div>
      )}
    </div>
  );
}

export function GroupEditor() {
  const group = useApp((s) => s.group);
  const chat = useApp((s) => (s.group?.chat ? s.chats.get(s.group.chat) ?? null : null));
  return <Dialog id="group" className="win bottom" labelledby="group-title" open={!!group} onClose={() => set({ group: null })}>{group && <Edit chat={chat} />}</Dialog>;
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
  const names = shortNames(choices.map((p) => ({ name: p.name, person: true })));
  const [first] = useState(was.members); // jo pehle se hain woh upar, chunne par jagah na badle
  const list = choices.map((p, i) => ({ id: p.username, name: p.name, label: names[i]!, seed: directId(me.username, p.username), photo: p.photo, face: p.username, asleep: !p.online }))
    .sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)) || Number(a.asleep) - Number(b.asleep) || a.name.localeCompare(b.name));
  return (
    <form id="group-form" noValidate onSubmit={onSubmit}>
      <Head id="group-title" title={chat ? 'Edit group' : 'New group'} onClose={() => set({ group: null })} />
      <Button id="group-photo" className="w-cam" aria-label="Choose a group photo" onClick={() => choosePhoto(setPhoto)}><Avatar photo={photo} seed={chat?.id ?? 'group'} group /><i><Icon name="camera" /></i></Button>
      <Field name="name" maxLength={40} placeholder="Group name" aria-label="Group name" value={name} onChange={(e) => setName(e.target.value)} />
      <textarea className="w-area low" name="about" rows={1} maxLength={300} dir="auto" placeholder="What is it about? (optional)" aria-label="Description" value={about} onChange={(e) => setAbout(e.target.value)} />
      <Title end={`${members.size} chosen`}>Who is in it</Title>
      <Faces id="group-people" name="Members" list={list} chosen={members} onPick={toggle} />
      {error}
      <button className="primary w-big" disabled={busy}>{busy ? <Doing>Saving</Doing> : chat ? 'Save' : 'Create group'}</button>
    </form>
  );
}
