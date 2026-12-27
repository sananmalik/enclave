// Birthday chunna: mahina aur din dono samne, aik aik dabane se. Browser ki apni fehrist (select) nahi: page zara khiske to woh band ho jati thi aur dobara chunna parta tha.
import { useState } from 'react';
import { daysIn, type Birthday } from '../lib/mood';
import { toast } from '../lib/motion';
import { errorText } from '../lib/net';
import { set, useApp, useMe } from '../state/store';
import { resync, saveProfile } from '../state/sync';
import { Button, Doing, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const birthdayText = ({ day, month }: Birthday) => `${day} ${MONTHS[month - 1]}`;
const close = () => set({ birthday: false });
export function BirthdayPicker() {
  const open = useApp((s) => s.birthday);
  return <Dialog id="birthday" className="bottom" labelledby="birthday-title" open={open} outside={false} onClose={close}>{open && <Picker />}</Dialog>;
}

function Picker() {
  const was = useMe().birthday;
  const [month, setMonth] = useState(was?.month ?? 0);
  const [picked, setDay] = useState(was?.day ?? 0); // chhote mahine par bhi yaad rehta hai: 31, April, phir May to 31 wapas
  const [busy, setBusy] = useState(false);
  const last = month ? daysIn(month) : 31;
  const day = picked <= last ? picked : 0;
  const save = async (birthday: Birthday | null) => {
    setBusy(true);
    try {
      await saveProfile({ birthday });
      close();
      toast(birthday ? `Your birthday is saved: ${birthdayText(birthday)}.` : 'Your birthday is removed.');
      resync().catch(() => {}); // mehfooz ho chuki: list der se bhi aaye to koi baat nahi
    } catch (e) { toast(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <header className="dialog-head"><h2 id="birthday-title">Your birthday</h2><IconButton icon="close" label="Close" data-close onClick={close} /></header>
      <p className="when" aria-live="polite">{day && month ? <strong>{birthdayText({ day, month })}</strong> : month ? `${MONTHS[month - 1]}: now choose the day` : day ? `${day}: now choose the month` : 'Choose the month and the day'}</p>
      <div className="months" role="group" aria-label="Month">
        {MONTHS.map((name, i) => <Button key={name} aria-label={name} aria-pressed={month === i + 1} onClick={() => setMonth(i + 1)}>{name.slice(0, 3)}</Button>)}
      </div>
      <div className="days" role="group" aria-label="Day">
        {Array.from({ length: 31 }, (_, i) => <Button key={i} disabled={i >= last} aria-pressed={day === i + 1} onClick={() => setDay(i + 1)}>{i + 1}</Button>)}
      </div>
      <div className="row">
        <Button id="birthday-save" className="primary" disabled={busy || !day || !month} onClick={() => void save({ day, month })}>{busy ? <Doing>Saving</Doing> : 'Save'}</Button>
        {was && <Button id="birthday-remove" className="quiet" disabled={busy} onClick={() => void save(null)}>Remove</Button>}
      </div>
    </>
  );
}
