// Apna character banana: har khane mein chehra wohi rehta hai jo ban raha hai, sirf woh hissa badalta hai. Is tarah chunne se pehle dikh jata hai.
import { useState } from 'react';
import { born, COLOURS, PARTS, surprise, type Look, type Part } from '../lib/look';
import { calm, move, SPRING, toast } from '../lib/motion';
import { errorText } from '../lib/net';
import { set, useApp, useMe } from '../state/store';
import { resync, saveProfile } from '../state/sync';
import { Avatar, Button, Doing, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

const close = () => set({ character: false });
export function CharacterMaker() {
  const open = useApp((s) => s.character);
  return <Dialog id="character" className="bottom" labelledby="character-title" open={open} outside={false} onClose={close}>{open && <Maker />}</Dialog>;
}

type Tab = Part | 'colour';
const TABS: [Tab, string][] = [['eyes', 'Eyes'], ['mouth', 'Mouth'], ['mark', 'Extras'], ['hat', 'Hat'], ['colour', 'Colour']];
function Maker() {
  const me = useMe();
  const first = born(me.username);
  const [look, setLook] = useState<Look>(me.look ?? first);
  const [tab, setTab] = useState<Tab>('eyes');
  const [busy, setBusy] = useState(false);
  const same = (a: Look, b: Look) => (Object.keys(b) as (keyof Look)[]).every((k) => a[k] === b[k]);
  const wear = (next: Look) => {
    setLook(next);
    if (!calm()) move(document.querySelector<HTMLElement>('#character .maker-stage .avatar'), [{ transform: 'scale(.94, .9)' }, { transform: 'none' }], { duration: 380, easing: SPRING });
  };
  const save = async () => {
    setBusy(true);
    try {
      await saveProfile({ photo: null, look: same(look, first) ? null : look });
      close();
      toast('Your character is ready.');
      await resync();
    } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  const options: { name: string; look: Look }[] = tab === 'colour'
    ? [{ name: 'Automatic', look: { ...look, colour: null } }, ...COLOURS.map((name, colour) => ({ name, look: { ...look, colour } }))]
    : PARTS[tab].map((name, i) => ({ name, look: { ...look, [tab]: i } }));
  return (
    <>
      <header className="dialog-head"><h2 id="character-title">Your character</h2><IconButton icon="close" label="Close" data-close onClick={close} /></header>
      <div className="maker-stage"><Avatar seed={me.username} look={look} className="big" /></div>
      <div className="maker-tabs" role="group" aria-label="What to change">{TABS.map(([id, label]) => <Button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</Button>)}</div>
      <div key={tab} className="maker-options" role="group" aria-label={TABS.find(([id]) => id === tab)![1]}>
        {options.map((o) => (
          <Button key={o.name} aria-label={o.name} title={o.name} aria-pressed={same(o.look, look)} onClick={() => wear(o.look)}><Avatar seed={me.username} look={o.look} /></Button>
        ))}
      </div>
      {tab === 'colour' && <p className="hint">Chats with you take this colour too. With Automatic, each chat keeps its own colour.</p>}
      {me.photo && <p className="hint">Saving replaces your profile photo with this character.</p>}
      <div className="row">
        <Button id="character-save" className="primary" disabled={busy} onClick={() => void save()}>{busy ? <Doing>Saving</Doing> : 'Save'}</Button>
        <Button id="character-surprise" className="quiet" onClick={() => wear(surprise())}>Surprise me</Button>
        <Button id="character-first" className="quiet" disabled={same(look, first)} onClick={() => wear(first)}>Original</Button>
      </div>
    </>
  );
}
