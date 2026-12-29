// Apna kirdaar banao: app ke asal hisse, yahin chalte hue.
import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { COLOURS, PARTS, surprise, type Look, type Part } from '../lib/look';
import { MOODS, type MoodId } from '../lib/mood';
import { AYESHA, BILAL, Face, HINA, Icon, laugh, OMAR, SARA, still, useBlink, useGaze, useSeen, USMAN, MARYAM } from './bits';
import { Lottie } from './Lottie';
import { Magnetic } from './motion';

type Tab = 'hat' | 'eyes' | 'mouth' | 'mark' | 'colour' | 'mood';
const TABS: [Tab, string][] = [['hat', 'Hat'], ['eyes', 'Eyes'], ['mouth', 'Mouth'], ['mark', 'Extra'], ['colour', 'Colour'], ['mood', 'Mood']];
const BARE: Look = { eyes: 0, mouth: 0, mark: 0, hat: 0, colour: null };

export function Faces() {
  const root = useRef<HTMLElement>(null), big = useRef<HTMLDivElement>(null), seen = useSeen(root);
  const [look, setLook] = useState<Look>({ eyes: 1, mouth: 1, mark: 2, hat: 3, colour: 3 });
  const [mood, setMood] = useState<MoodId | null>(null), [tab, setTab] = useState<Tab>('hat'), [bang, setBang] = useState(0);
  useGaze(root, seen); useBlink(root, seen);
  const hop = () => { if (!still()) big.current?.animate([{ transform: 'none' }, { transform: 'scale(1.07, .9)', offset: 0.22 }, { transform: 'translateY(-13%) scale(.96, 1.05)', offset: 0.55 }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.3, .8, .4, 1)' }); };
  const put = (next: Partial<Look>) => { setLook({ ...look, ...next }); hop(); };
  const who = { name: 'you', k: look.colour ?? 3, look };
  const part = tab as Part;
  return (
    <section className={`faces k${who.k}`} id="faces" ref={root}>
      <i className="wash" />
      <div className="faces-text">
        <h2>Nobody here is a grey circle</h2>
        <p className="lead">Everyone in Enclave has a character. Yours is made of these parts, so try it on. It looks around, laughs when a joke lands, falls asleep when you go offline and wears a party hat on your birthday.</p>
        <Magnetic><button type="button" className="go second" onClick={() => { setLook(surprise()); setMood(null); hop(); setBang((n) => n + 1); }}><Icon name="dice" />Surprise me</button></Magnetic>
      </div>
      <div className="mirror" ref={big} onClick={() => laugh(big.current!.querySelector('.avatar'))}><Lottie name="burst" play={bang} className="bang" /><Face who={who} mood={mood} /></div>
      <div className="glass maker">
        <div className="tabs" role="group" aria-label="Part of the character">{TABS.map(([id, name]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{tab === id && <motion.i layoutId="maker-lit" className="tab-lit" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}<span>{name}</span></button>)}</div>
        <div className="parts" key={tab}>
          {tab === 'colour' ? COLOURS.map((name, i) => <button key={name} type="button" className={`k${i}`} aria-label={name} aria-pressed={(look.colour ?? 3) === i} onClick={() => put({ colour: i })}><i className="drop" /></button>)
            : tab === 'mood' ? [null, ...Object.keys(MOODS) as MoodId[]].map((id) => <button key={id ?? 'none'} type="button" aria-label={id ? MOODS[id] : 'No mood'} aria-pressed={mood === id} onClick={() => { setMood(id); hop(); }}><Face who={who} mood={id} /></button>)
              : PARTS[part].map((name, i) => <button key={name} type="button" aria-label={name} aria-pressed={look[part] === i} onClick={() => put({ [part]: i })}><Face who={{ ...who, look: { ...(tab === 'hat' ? BARE : look), hat: tab === 'hat' ? i : 0, [part]: i } }} /></button>)}
        </div>
      </div>
      <div className="row" aria-hidden="true">{[HINA, OMAR, SARA, USMAN, AYESHA, BILAL, MARYAM].map((f) => <span key={f.name} onPointerEnter={(e) => laugh(e.currentTarget.firstElementChild)}><Face who={f} /></span>)}</div>
    </section>
  );
}
