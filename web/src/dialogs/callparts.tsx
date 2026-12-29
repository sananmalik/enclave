// Call ke woh hisse jo do logon wali aur group wali dono screen mein aik se hain.
import { useEffect, useState } from 'react';
import { spokenFor } from '../lib/format';
import { onPhone } from '../lib/motion';
import { pickMic, pickSpeaker, useCall, type Call, type Gear } from '../state/call';
import { stepAside } from '../state/callplace';
import { openChat } from '../state/open';
import { get } from '../state/store';
import { Button, Icon, type IconName } from '../ui/basics';

/** Har second sirf yeh likhai badalti hai. */
export function Clock({ since }: { since: number }) {
  const [, turn] = useState(0);
  useEffect(() => { const t = setInterval(() => turn((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  return <time>{spokenFor(Math.max(0, Math.floor((Date.now() - since) / 1000)))}</time>;
}

export const Key = ({ icon, label, className = '', ...rest }: { id: string; icon: IconName; label: string; className?: string; disabled?: boolean; onClick(): void; 'aria-pressed'?: boolean; 'aria-expanded'?: boolean }) => (
  <Button {...rest} className={`call-key ${className}`}><i><Icon name={icon} /></i><span>{label}</span></Button>
);

export function Gears({ done }: { done(): void }) {
  const { mics, speakers, mic, speaker } = useCall();
  const list = (title: string, all: Gear[], now: string, pick: (id: string) => void) => all.length > 1 && (
    <fieldset><legend>{title}</legend>{all.map((g) => <Button key={g.id} role="radio" aria-checked={g.id === now} onClick={() => { pick(g.id); done(); }}><span className="cut">{g.label}</span>{g.id === now && <Icon name="one" />}</Button>)}</fieldset>
  );
  return <div className="call-gears">{list('Speaker', speakers, speaker || (speakers.find((g) => g.id === 'default') ?? speakers[0])?.id || '', pickSpeaker)}{list('Microphone', mics, mic, pickMic)}</div>;
}

/** Us chat mein jao. Phone par call upar patti ban jati hai, computer par chat ke upar baith jati hai. Computer par tarteeb ulti: pehle chat aaye, warna beech mein ghar jhalakta hai. */
export const toChat = (call: Call) => { if (onPhone()) stepAside(); void openChat(call.chat); if (get().current === call.chat) stepAside(); };
