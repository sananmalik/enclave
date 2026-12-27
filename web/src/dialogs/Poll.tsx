// Naya poll: sawal, do se das tak jawab, kitne chune ja sakte hain, aur kab band ho.
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { localTime } from '../lib/format';
import { endOf, ENDS, type Ends } from '../lib/quick';
import { failure } from '../lib/net';
import { sendPoll } from '../state/outbox';
import { MAX_OPTIONS } from '../state/read';
import { set, useApp } from '../state/store';
import { Button, Icon, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { useForm } from '../ui/form';
import { Choice } from '../ui/Set';
import { Field, Head } from '../ui/Win';

const close = () => set({ poll: null });

export function PollMaker() {
  const chat = useApp((s) => s.poll);
  return (
    <Dialog id="poll-dialog" className="win bottom" labelledby="poll-title" open={!!chat} onClose={close}>
      {chat && <PollForm chat={chat} />}
    </Dialog>
  );
}

const TONES = [0, 7, 2, 1, 5, 3, 6, 4, 0, 7]; // har jawab ka apna rang, chat ke kirdaaron wale

function PollForm({ chat }: { chat: string }) {
  const [options, setOptions] = useState(['', '']);
  const [multi, setMulti] = useState(false);
  const [ends, setEnds] = useState<Ends>('never');
  const answers = useRef<HTMLDivElement>(null);
  const { busy, error, onSubmit } = useForm(async ({ question = '', closes }) => {
    const ask = question.trim();
    const list = options.map((o) => o.trim()).filter(Boolean);
    if (!ask) throw failure('local', 'Write a question.');
    if (list.length < 2) throw failure('local', 'Add at least two answers.');
    if (new Set(list).size !== list.length) throw failure('local', 'Each answer must be different.');
    const end = endOf(ends, closes);
    if (end === null) throw failure('bad_time');
    sendPoll(chat, ask, list, multi, end);
    close();
  });
  const change = (i: number, value: string) => setOptions((list) => list.map((o, j) => (j === i ? value : o)));
  const add = () => { flushSync(() => setOptions([...options, ''])); answers.current!.querySelectorAll('input')[options.length]?.focus(); };
  return (
    <form id="poll-form" noValidate onSubmit={onSubmit}>
      <Head id="poll-title" title="New poll" onClose={close} />
      <Field name="question" maxLength={300} placeholder="Ask something" aria-label="Question" />
      <p className="w-label">Answers</p>
      <div ref={answers} className="w-answers">
        {options.map((o, i) => (
          <div key={i} className="w-field"><b className={`w-let k${TONES[i]}`} aria-hidden="true">{String.fromCharCode(65 + i)}</b>
            <input value={o} maxLength={100} dir="auto" autoComplete="off" aria-label={`Answer ${i + 1}`} placeholder={`Answer ${i + 1}`} onChange={(e) => change(i, e.target.value)} />
            {options.length > 2 && <IconButton icon="close" label={`Remove answer ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))} />}</div>
        ))}
        {options.length < MAX_OPTIONS && <Button id="poll-add" className="w-field w-add" onClick={add}><Icon name="plus" />Add an answer</Button>}
      </div>
      <Button id="poll-multi" className="opt plain" role="switch" aria-checked={multi} onClick={() => setMulti(!multi)}><span className="opt-words"><strong>More than one answer</strong></span><i className="switch" /></Button>
      <Choice<Ends> id="poll-ends" name="ends" legend="Closes" list={ENDS} value={ends} onPick={setEnds} />
      {ends === 'pick' && <Field className="late" name="closes" type="datetime-local" aria-label="Closing time" defaultValue={localTime(Date.now() + 86_400_000)} min={localTime(Date.now())} />}
      {error}
      <button className="primary w-big" disabled={busy}>Send poll</button>
    </form>
  );
}
