// Settings > Appearance: har chunao ki tasveer samne, taake dabane se pehle pata ho kya milega. Sab isi device par.
import { useState } from 'react';
import { hue } from '../lib/format';
import { buzz, canBuzz } from '../lib/haptic';
import { buzzing } from '../lib/local';
import { isWinter } from '../lib/snow';
import { setBuzz, setCompact, setSnow, setStars } from '../state/actions';
import { useApp, useMe } from '../state/store';
import { PAINTS, setSkin, SIZES, type Skin, type Theme } from '../state/theme';
import { Group, Toggle } from '../ui/Set';

const MODES: [Theme, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Same as device']];
export const COLOUR_NAMES: Record<Skin['paint'], string> = { enclave: 'Enclave', ocean: 'Ocean', forest: 'Forest', grape: 'Grape', rose: 'Rose', clay: 'Clay' };
const SIZE_NAMES: Record<Skin['text'], string> = { small: 'Small', normal: 'Normal', large: 'Large', huge: 'Largest' };

export function Appearance() {
  const { theme, paint, black, text } = useApp((s) => s.skin);
  const compact = useApp((s) => s.compact);
  const snow = useApp((s) => s.snow);
  const stars = useApp((s) => s.starry);
  const [felt, setFelt] = useState(buzzing.get);
  const winter = useApp((s) => isWinter(s.today));
  const me = useMe();
  const size = SIZES.indexOf(text);
  return (
    <>
      <Group title="Light or dark">
        <fieldset id="appearance" className="looks"><legend className="sr">Light or dark</legend>
          {MODES.map(([value, label]) => <label key={value}><input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setSkin({ theme: value })} /><span><i className={`tint-room ${value}`} aria-hidden="true"><i /><i /><i /></i>{label}</span></label>)}
        </fieldset>
      </Group>
      <Group title="Colours">
        <fieldset id="paints" className="looks paints"><legend className="sr">Colours</legend>
          {PAINTS.map((value) => <label key={value}><input type="radio" name="paint" value={value} checked={paint === value} onChange={() => setSkin({ paint: value })} /><span data-tint={value}><i className="split" aria-hidden="true" />{COLOUR_NAMES[value]}</span></label>)}
        </fieldset>
      </Group>
      <Group title="Text size">
        <div className={`sizes k${me.look?.colour ?? hue(me.username)}`}>
          <p aria-hidden="true">See you all on Saturday</p>
          <label className="size-line"><small aria-hidden="true">A</small>
            <input id="text-size" type="range" min={0} max={SIZES.length - 1} step={1} value={size} aria-label="Text size" aria-valuetext={SIZE_NAMES[text]} onChange={(e) => { buzz('tick'); setSkin({ text: SIZES[Number(e.target.value)]! }); }} />
            <strong aria-hidden="true">A</strong></label>
          <output htmlFor="text-size">{SIZE_NAMES[text]}</output>
        </div>
      </Group>
      <Group title="Home screen" note="Appearance is saved on this device only.">
        <fieldset id="list-size" className="looks two"><legend className="sr">Chat list</legend>
          {([[false, 'Large'], [true, 'List']] as const).map(([value, label]) => (
            <label key={label}><input type="radio" name="list-size" value={label} checked={compact === value} onChange={() => setCompact(value)} /><span><i className={`plan${value ? '' : ' big'}`} aria-hidden="true">{Array.from({ length: value ? 4 : 6 }, (_, i) => <i key={i} />)}</i>{label}</span></label>
          ))}
        </fieldset>
        <Toggle id="stars" icon="star" tone={60} on={stars} disabled={theme === 'light'} note={theme === 'light' ? 'Only when it is dark' : undefined} onClick={() => setStars(!stars)}>Stars at night</Toggle>
        <Toggle id="black" icon="sun" tone={255} on={black} disabled={theme === 'light'} note="Easier on the eyes, and saves battery on AMOLED screens" onClick={() => setSkin({ black: !black })}>Pure black when dark</Toggle>
        {winter && <Toggle id="snow" icon="snow" tone={220} on={snow} onClick={() => setSnow(!snow)}>Winter snow</Toggle>}
        {canBuzz() && <Toggle id="buzz" icon="bell" tone={155} on={felt} onClick={() => { setBuzz(!felt); setFelt(!felt); }}>Vibrate on touch</Toggle>}
      </Group>
    </>
  );
}
