// Baad mein bhejna: abhi likho aur lock karo, server waqt par bhejta hai.
import { useEffect, useState } from 'react';
import { dueText, localTime } from '../lib/format';
import { toast } from '../lib/motion';
import { errorText, failure } from '../lib/net';
import type { Scheduled as Waiting } from '../types';
import { cancelScheduled, clearScheduled, loadScheduled, scheduleMessage } from '../state/actions';
import { set, useApp } from '../state/store';
import { Button, Doing, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';

const close = () => set({ schedule: null });

export function ScheduleMaker() {
  const chat = useApp((s) => s.schedule);
  return (
    <Dialog id="schedule-dialog" className="bottom" labelledby="schedule-title" open={!!chat} onClose={close}>
      {chat && <ScheduleForm chat={chat} />}
    </Dialog>
  );
}

function ScheduleForm({ chat }: { chat: string }) {
  const draft = useApp((s) => s.drafts.get(chat)?.text ?? '');
  const [soon] = useState(() => Math.ceil((Date.now() + 3_600_000) / 300_000) * 300_000); // agle ghante, 5 minute par
  const { busy, error, onSubmit } = useForm(async ({ text = '', when = '' }) => {
    const due = new Date(when).getTime();
    if (!text.trim()) throw failure('local', 'Write the message.');
    if (!Number.isFinite(due) || due < Date.now() + 60_000) throw failure('local', 'Choose a time at least one minute from now.');
    await scheduleMessage(chat, text.trim(), due);
    clearScheduled(chat, draft.trim());
    close();
    toast(`Scheduled for ${dueText(due)}`);
  });
  return (
    <form id="schedule-form" className="poll-form" noValidate onSubmit={onSubmit}>
      <h2 id="schedule-title">Schedule a message</h2>
      <label>Message <textarea name="text" rows={3} maxLength={4000} dir="auto" defaultValue={draft} /></label>
      <label>Send at <input name="when" type="datetime-local" defaultValue={localTime(soon)} min={localTime(Date.now())} /></label>
      <p className="hint">It is locked now and sent at this time, even if your device is off. People who join a group after now cannot read it.</p>
      {error}
      <div className="row"><button className="primary" disabled={busy}>{busy ? <Doing>Scheduling</Doing> : 'Schedule'}</button><Button className="quiet" onClick={close}>Cancel</Button></div>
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
    <section id="scheduled" className="lines"><h3>Scheduled messages</h3>
      {list.map((s) => (
        <div key={s.id} className="member-row scheduled-row">
          <span className="row-main"><span className="cut" dir="auto">{s.content?.text ?? 'This message could not be opened'}</span><small>{dueText(s.due)}</small></span>
          <IconButton icon="close" label="Cancel scheduled message" title="Cancel" onClick={() => void stop(s.id)} />
        </div>
      ))}
    </section>
  );
}
