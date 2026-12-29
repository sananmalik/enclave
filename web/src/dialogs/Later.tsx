// "Abhi nahi": dost ko aik line jati hai ke kab wapas call karoge, aur us waqt mujhe yaad dilaya jata hai.
import { useState } from 'react';
import { shortName } from '../lib/format';
import { toast } from '../lib/motion';
import { quickTimes, type Quick } from '../lib/quick';
import { remindAt } from '../state/actions';
import { sendTextTo } from '../state/outbox';
import { peer } from '../state/select';
import { get, set, useApp } from '../state/store';
import { Button } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { Head } from '../ui/Win';

const close = () => set({ later: null });
export function CallLater() {
  const chat = useApp((s) => s.later);
  return <Dialog id="later-dialog" className="win bottom" labelledby="later-title" open={!!chat} onClose={close}>{chat && <Times key={chat} chat={chat} />}</Dialog>;
}
const HALF = 30 * 60_000;
function Times({ chat }: { chat: string }) {
  const name = useApp((s) => { const c = s.chats.get(chat); return shortName((c && peer(s, c)?.name) ?? 'them'); });
  const [times] = useState<Quick[]>(() => { const at = Date.now() + HALF; return [{ name: 'In 30 minutes', note: new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), at, words: 'in 30 minutes' }, ...quickTimes()]; });
  const [pick, setPick] = useState(0);
  const said = `I will call you back ${times[pick]!.words}`;
  const send = () => {
    const cid = sendTextTo(chat, said);
    close();
    if (!cid || !get().me) { toast('This could not be sent.'); return; }
    remindAt(cid, chat, pick ? times[pick]!.at : Date.now() + HALF, `Call ${name} back`);
    toast(`${name} knows. You will be reminded if Enclave is open.`);
  };
  return (
    <>
      <Head id="later-title" title={`Call ${name} later`} onClose={close} />
      <fieldset className="w-chips"><legend className="w-label">When</legend>
        <div>{times.map((t, i) => <label key={t.name}><input type="radio" name="later" checked={pick === i} onChange={() => setPick(i)} /><span>{t.name}<small>{t.note}</small></span></label>)}</div></fieldset>
      <p className="later-said" dir="auto">{said}</p>
      <Button id="later-send" className="primary w-big" onClick={send}>Tell {name}</Button>
      <p className="hint w-low">This goes to your chat as a normal message.</p>
    </>
  );
}
