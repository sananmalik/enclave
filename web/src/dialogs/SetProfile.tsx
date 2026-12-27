// Settings > Edit profile: baayein taraf main jaisa sab ko dikhta hon, daayein taraf baqi maloomat.
import { useEffect, useRef, useState } from 'react';
import { hue } from '../lib/format';
import { born, COLOURS } from '../lib/look';
import { calm, onPhone, toast } from '../lib/motion';
import { errorText, failure } from '../lib/net';
import { choosePhoto, takePhoto } from '../state/actions';
import { keepUnsaved } from '../state/settings';
import { get, set, useMe } from '../state/store';
import { resync, saveProfile } from '../state/sync';
import { Avatar, Button, Doing, Icon, IconButton, Toned } from '../ui/basics';
import { useForm } from '../ui/form';
import { Group, Opt } from '../ui/Set';
import { birthdayText } from './Birthday';

const ABOUTS = ['Available', 'Busy', 'At work', 'Studying', 'In a meeting', 'Sleeping', 'Urgent messages only'];

export function Profile() {
  const me = useMe();
  const face = me.look ?? born(me.username);
  const colour = me.look?.colour ?? hue(me.username);
  const [picked, setPicked] = useState<string | null>(); // undefined: photo nahi chheri
  const [name, setName] = useState(me.name);
  const [about, setAbout] = useState(me.about);
  const [tint, setTint] = useState<number | null>(null); // dabaya hua rang foran, server ke jawab se pehle
  const photo = picked === undefined ? me.photo : picked;
  const changed = picked !== undefined || name !== me.name || about !== me.about;
  const shown = tint ?? colour;
  useEffect(() => setPicked(undefined), [me.photo, JSON.stringify({ ...face, colour: 0 })]); // character abhi mehfooz hua: purani chuni hui photo us ke upar na lage
  useEffect(() => { if (changed) document.activeElement?.closest('#profile-form input')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, [changed]); // Save ki patti us khaane ko na dhake jo abhi badla
  useEffect(() => { keepUnsaved(changed); return () => keepUnsaved(false); }, [changed]);
  // Naam kisi aur device par badla, aur yahan chhera nahi gaya: naya dikhao.
  const was = useRef({ name: me.name, about: me.about });
  useEffect(() => {
    if (name === was.current.name) setName(me.name);
    if (about === was.current.about) setAbout(me.about);
    was.current = { name: me.name, about: me.about };
  }, [me.name, me.about]);
  const { busy, error, onSubmit } = useForm(async () => {
    if (!name.trim()) throw failure('bad_name');
    const next = { name: name.trim(), photo, about: about.trim() };
    await saveProfile(next);
    keepUnsaved(false);
    setPicked(undefined);
    setName(next.name);
    setAbout(next.about);
    if (get().settings === 'profile' && onPhone()) set({ settings: 'home' });
    toast('Your profile is saved.');
    await resync();
  });
  const undo = () => { setPicked(undefined); setName(me.name); setAbout(me.about); };
  const wear = async (i: number) => {
    if (i === shown) return;
    setTint(i);
    try { await saveProfile({ look: { ...face, colour: i } }); await resync(); } catch (e) { toast(errorText(e)); } finally { setTint(null); }
  };
  return (
    <>
      <form id="profile-form" className={`prof${changed ? ' changed' : ''}`} noValidate onSubmit={onSubmit}>
        <section className={`prof-me k${shown}`}>
          <Button id="my-photo" className="prof-face" aria-label="Change your photo" onClick={() => choosePhoto(setPicked)}>
            <Avatar photo={photo} seed={me.username} look={tint === null ? undefined : { ...face, colour: tint }} /></Button>
          <strong dir="auto">{name.trim() || me.name}</strong>
          <small id="my-username">@{me.username}</small>
          {about.trim() && <q dir="auto">{about.trim()}</q>}
          <span className="prof-do">
            <Button id="character-open" className="set-main" onClick={() => set({ character: true })}><Icon name="smile" />{photo ? 'Use a character' : 'Edit character'}</Button>
            <Button id="photo-pick" className="set-soft" onClick={() => choosePhoto(setPicked)}><Icon name="photo" />Photo</Button>
            <IconButton id="photo-take" className="set-soft" icon="camera" label="Take a photo" title="Take a photo" onClick={() => takePhoto(setPicked)} />
          </span>
          {photo && <Button id="photo-remove" className="link" onClick={() => setPicked(null)}>Remove photo</Button>}
          <span className="prof-tints" role="group" aria-label="Your colour">{COLOURS.map((c, i) => <Button key={c} className={`k${i}`} aria-label={c} title={c} aria-pressed={shown === i} onClick={() => void wear(i)}><i /></Button>)}</span>
        </section>
        <div className="prof-more">
          <Group title="Everyone you chat with sees this">
            <label className="opt field-line"><Toned icon="text" tone={255} /><span className="opt-words"><small>Name</small><input name="name" maxLength={40} dir="auto" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></span><Icon name="edit" /></label>
            <label className="opt field-line"><Toned icon="smile" tone={40} /><span className="opt-words"><small>About</small><input name="about" maxLength={120} dir="auto" placeholder="A few words about you" autoComplete="off" value={about} onChange={(e) => setAbout(e.target.value)} /></span><Icon name="edit" /></label>
            <div className="quick-picks" role="group" aria-label="Ready-made texts">{ABOUTS.map((t) => <Button key={t} aria-pressed={about === t} onClick={() => setAbout(about === t ? '' : t)}>{t}</Button>)}</div>
            <Opt id="birthday-open" icon="cake" tone={350} note="You wear a party hat that day. No year is saved." end={<Icon name="edit" />} onClick={() => set({ birthday: true })}>{me.birthday ? birthdayText(me.birthday) : 'Add your birthday'}</Opt>
          </Group>
          {me.email !== undefined && (
            <Group title="Only you see this">
              <Opt id="profile-email" icon="letter" tone={300} note="For a code, if you forget your password" end={<Icon name="edit" />} onClick={() => set({ email: true })}>{me.email ? <span dir="ltr">{me.email}</span> : 'Add your email'}</Opt>
            </Group>
          )}
          {me.role !== 'owner' && <Group><Opt id="delete-open" icon="bin" tone={25} danger onClick={() => set({ deleting: true })}>Delete my account</Opt></Group>}
        </div>
        {changed && <div className="prof-save">{error}<span>You have changes that are not saved.</span><Button className="set-soft" onClick={undo}>Undo</Button><button className="set-main" disabled={busy}>{busy ? <Doing>Saving</Doing> : 'Save'}</button></div>}
      </form>
    </>
  );
}
