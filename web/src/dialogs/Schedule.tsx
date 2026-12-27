// Baad mein bhejna: abhi likho aur lock karo, server waqt par bhejta hai.
import { useEffect, useState } from 'react';
import { dueText, localTime } from '../lib/format';
import { toast } from '../lib/motion';
import { quickTimes, whenWords } from '../lib/quick';
import { errorText, failure } from '../lib/net';
import type { Scheduled as Waiting } from '../types';
import { cancelScheduled, clearScheduled, loadScheduled, scheduleMessage } from '../state/actions';
import { set, useApp } from '../state/store';
import { Doing, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';
import { Box, Field, Head, Title } from '../ui/Win';

const close = () => set({ schedule: null });

export function ScheduleMaker() {
  const chat = useApp((s) => s.schedule);
  return (
    <Dialog id="schedule-dialog" className="win bottom" labelledby="schedule-title" open={!!chat} onClose={close}>
      {chat && <ScheduleForm chat={chat} />}
    </Dialog>
  );
}

function ScheduleForm({ chat }: { chat: string }) {
  const draft = useApp((s) => s.drafts.get(chat)?.text ?? '');
  const [quick] = useState(() => quickTimes());
  const [pick, setPick] = useState(() => quick.findIndex((q) => new Date(q.at).getHours() === 9)); // -1: khud chunna
  const [own, setOwn] = useState(() => localTime(Math.ceil((Date.now() + 3_600_000) / 300_000) * 300_000)); // agle ghante, 5 minute par
  const chosen = quick[pick];
  const due = chosen?.at ?? new Date(own).getTime();
  const { busy, error, onSubmit } = useForm(async ({ text = '' }) => {
    if (!text.trim()) throw failure('local', 'Write the message.');
    if (!Number.isFinite(due) || due < Date.now() + 60_000) throw failure('local', 'Choose a time at least one minute from now.');
    await scheduleMessage(chat, text.trim(), due);
    clearScheduled(chat, draft.trim());
    close();
    toast(`Scheduled for ${dueText(due)}`);
  });
  const chip = (i: number, name: string, note: string) => <label key={name}><input type="radio" name="pick" checked={pick === i} onChange={() => setPick(i)} /><span>{name}<small>{note}</small></span></label>;
  return (
    <form id="schedule-form" noValidate onSubmit={onSubmit}>
      <Head id="schedule-title" title="Schedule a message" onClose={close} />
      <textarea className="w-area" name="text" rows={3} maxLength={4000} dir="auto" placeholder="Write a message" aria-label="Message" defaultValue={draft} />
      <fieldset className="w-chips"><legend className="w-label">When</legend>
        <div>{quick.map((q, i) => chip(i, q.name, q.note))}{chip(-1, 'Another time', 'Pick a day and hour')}</div></fieldset>
      {!chosen && <Field className="late" name="when" type="datetime-local" aria-label="Send at" value={own} min={localTime(Date.now())} onChange={(e) => setOwn(e.target.value)} />}
      {error}
      <button className="primary w-big" disabled={busy}>{busy ? <Doing>Scheduling</Doing> : `Send ${chosen ? chosen.words : Number.isFinite(due) ? whenWords(due) : 'later'}`}</button>
      <p className="hint w-low">It is locked now and sent even if this device is off. People who join a group after now cannot read it.</p>
    </form>
  );
}

/** Chat ki maloomat mein: is chat ke mere scheduled messages, rokne ke button ke saath. */
export function ScheduledList({ chat }: { chat: string }) {
  const [list, setList] = useState<Waiting[] | null>(null);
  const load = () => loadScheduled(chat).then(setList, () => setList([]));
  useEffect(() => { void load(); }, [chat]);
  if (!list?.length) return null;
  const stop = async (id: number) => {
    try { await cancelScheduled(id); await load(); toast('Scheduled message cancelled'); } catch (e) { toast(errorText(e)); }
  };
  return (
    <><Title end={list.length}>Scheduled messages</Title>
      <Box id="scheduled">{list.map((s) => (
        <div key={s.id} className="opt still"><span className="opt-words"><strong className="cut" dir="auto">{s.content?.text ?? 'This message could not be opened'}</strong><small>{dueText(s.due)}</small></span>
          <IconButton icon="close" label="Cancel scheduled message" title="Cancel" onClick={() => void stop(s.id)} /></div>
      ))}</Box></>
  );
}
