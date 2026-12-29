// "Report a problem": kahan masla hai, kya hua, chaho to screenshot. Neeche apni bheji hui reports aur team ka jawab.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BUG_PLACES, factList } from '../lib/bugs';
import { BLANK } from '../lib/edit';
import { clock, dayName } from '../lib/format';
import { buzz } from '../lib/haptic';
import { prepareShot } from '../lib/media';
import { toast } from '../lib/motion';
import { api, codeOf, errorText } from '../lib/net';
import { deviceFacts } from '../lib/trouble';
import { arriving, bugDraft, dropBugDraft, keepBugDraft, type BugDraft } from '../state/report';
import { ask, useApp } from '../state/store';
import type { Bug, BugPlace } from '../types';
import { Button, Doing, Icon, IconButton, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { inApp } from '../ui/Install';
import { Choice, Group, Opt, Toggle } from '../ui/Set';
import { editor, PhotoEdit } from './PhotoEdit';

const MOST = 2000;
const ICONS: Record<BugPlace, IconName> = { chats: 'chats', calls: 'call', stories: 'ring', wall: 'board', notifications: 'bell', login: 'key', other: 'dots' };
const HINTS: Record<BugPlace, string> = {
  chats: 'For example: the list jumps when I scroll up', calls: 'For example: the call connects, but I hear nothing', stories: 'For example: my photo stays grey after posting',
  wall: 'For example: my note went to the wrong place', notifications: 'For example: nothing arrives while the phone is locked', login: 'For example: the code never came to my email', other: 'What did you do, and what happened then?',
};
const PLACES = Object.keys(BUG_PLACES) as BugPlace[];
type Side = 'new' | 'mine';
const SIDES: [Side, string][] = [['new', 'New report'], ['mine', 'My reports']];

export function ReportPage() {
  const news = useApp((s) => s.server.bugs?.news ?? 0);
  const [side, setSide] = useState<Side>(() => (arriving.mine || news ? 'mine' : 'new'));
  useEffect(() => { arriving.mine = false; }, []);
  return (
    <>
      <div className="bug-sides"><Choice<Side> name="bug-side" legend="What to show" list={SIDES} value={side} onPick={setSide} /></div>
      {side === 'new' ? <NewReport sent={() => setSide('mine')} /> : <MyReports write={() => setSide('new')} />}
    </>
  );
}

function NewReport({ sent }: { sent(): void }) {
  const [draft, setDraft] = useState(bugDraft);
  const [facts] = useState(() => deviceFacts(inApp()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const words = useRef<HTMLTextAreaElement>(null);
  const change = (more: Partial<BugDraft>) => { const next = { ...draft, ...more }; keepBugDraft(next); setDraft(next); setError(''); };
  const { place, text, shot, device } = draft;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!place) { setError('Choose where the problem is.'); return; }
    if (!text.trim()) { setError('Write what went wrong.'); words.current!.focus(); return; }
    setBusy(true);
    try {
      await api('bug', { place, text: text.trim(), device: device ? facts : null, picture: shot && await prepareShot(shot) });
      dropBugDraft();
      toast('Sent. Thank you for telling us.');
      sent();
    } catch (err) { setError(codeOf(err) === 'too_many' ? 'You have sent 10 reports in one day. Try again tomorrow.' : errorText(err)); buzz('no'); setBusy(false); }
  };
  return (
    <form id="bug-form" className="bug-form" noValidate onSubmit={(e) => void send(e)}>
      <fieldset className="bug-places"><legend>Where is the problem?</legend>
        <div>{PLACES.map((p) => <label key={p}><input type="radio" name="place" value={p} checked={place === p} onChange={() => change({ place: p })} /><span><Icon name={ICONS[p]} />{BUG_PLACES[p]}</span></label>)}</div></fieldset>
      <label className="bug-label" htmlFor="bug-text">What went wrong?</label>
      <textarea ref={words} id="bug-text" className="w-area" rows={4} maxLength={MOST} dir="auto" placeholder={HINTS[place ?? 'other']} value={text} onChange={(e) => change({ text: e.target.value })} />
      {text.length > MOST - 200 && <p className="hint bug-left" role="status">{MOST - text.length} letters left</p>}
      <Group>
        {shot ? <Shot file={shot} edit={() => setEditing(true)} drop={() => change({ shot: null })} />
          : <Opt id="bug-shot" icon="photo" tone={300} note="You can hide names and faces before you send it" onClick={() => picker.current!.click()}>Add a screenshot</Opt>}
        <Toggle id="bug-device" icon="phone" tone={220} on={device} note={device ? 'Exactly this is sent with your report' : 'Nothing about this device is sent'} onClick={() => change({ device: !device })}>Device details</Toggle>
        {device && <dl className="bug-facts">{factList(facts).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
      </Group>
      <input ref={picker} id="bug-file" type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) change({ shot: f }); }} />
      <p className="bug-plain"><Icon name="info" /><span>A report is not an encrypted chat: the people who run this server can read it. Your messages and contacts are never added to it.</span></p>
      <p className="error" role="alert">{error}</p>
      <button id="bug-send" className="primary w-big" disabled={busy}>{busy ? <Doing>Sending</Doing> : 'Send report'}</button>
      <Dialog id="bug-edit" className="bottom packing" label="Edit the screenshot" open={editing && !!shot} onClose={() => { if (editor.leave) editor.leave(); else setEditing(false); }}>
        {editing && shot && <PhotoEdit file={shot} begin={BLANK} tool="hide" onCancel={() => setEditing(false)} onDone={(next) => { change({ shot: next }); setEditing(false); }} />}
      </Dialog>
    </form>
  );
}
function Shot({ file, edit, drop }: { file: File; edit(): void; drop(): void }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return (
    <div className="opt still bug-shot">{url && <img src={url} alt="Your screenshot" />}
      <span className="opt-words"><strong>Screenshot</strong><small>Look for names and messages in it</small></span>
      <Button id="bug-hide" className="set-soft" onClick={edit}><Icon name="hide" />Hide something</Button>
      <IconButton id="bug-drop" icon="close" label="Remove the screenshot" title="Remove" onClick={drop} /></div>
  );
}

const STATES: Record<Bug['state'], [string, IconName]> = { new: ['Sent', 'one'], doing: ['Being fixed', 'clock'], fixed: ['Fixed', 'two'], closed: ['Closed', 'close'] };
function MyReports({ write }: { write(): void }) {
  const at = useApp((s) => s.server.bugs?.at ?? 0); // team ne kuch badla: fehrist taaza
  const open = useApp((s) => s.settings === 'report'); // band dabba apna aakhri safha rakhta hai: tab koi jawab "dekha hua" na bane
  const [list, setList] = useState<Bug[] | null>(null);
  const [error, setError] = useState('');
  const [fresh] = useState(() => new Set<number>()); // is dafa kaun se jawab naye thay: dekhte hi nishan na ure
  const load = () => {
    setError('');
    api<{ bugs: Bug[] }>('bugs').then(({ bugs }) => {
      for (const b of bugs) if (b.news) fresh.add(b.id);
      setList(bugs);
      if (bugs.some((b) => b.news)) api('bugs-seen', {}).catch(() => {});
    }, (e: unknown) => setError(errorText(e)));
  };
  useEffect(() => {
    if (!open) return;
    if (!document.hidden) return load();
    const off = new AbortController(); // doosri tab saamne hai: wapas aane par
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { off.abort(); load(); } }, { signal: off.signal });
    return () => off.abort();
  }, [at, open]);
  if (error && !list) return <p className="bug-none">{error} <Button className="link" onClick={load}>Try again</Button></p>;
  if (!list) return <p className="bug-none" role="status"><Doing>Loading</Doing></p>;
  if (!list.length) return <div id="bug-list" className="bug-none"><p>You have not reported anything yet. When you do, the answer appears here.</p><Button className="set-main" onClick={write}>Write a report</Button></div>;
  const drop = async (b: Bug) => {
    if (!await ask('The report, its picture and the answer are deleted for the team too.', 'Delete', true, 'Delete this report?')) return;
    try { await api('bug-delete', { id: b.id }); setList((l) => l && l.filter((x) => x.id !== b.id)); } catch (e) { toast(errorText(e)); }
  };
  return (
    <><ul id="bug-list" className="bug-list">{list.map((b) => <Mine key={b.id} bug={b} fresh={fresh.has(b.id)} drop={() => void drop(b)} />)}</ul>
      <p className="hint bug-end">Finished reports delete themselves after 90 days.</p></>
  );
}
function Mine({ bug, fresh, drop }: { bug: Bug; fresh: boolean; drop(): void }) {
  const [state, icon] = STATES[bug.state];
  const reply = bug.reply ?? (bug.state === 'fixed' ? 'This is fixed. Thank you for telling us.' : null);
  return (
    <li className={`bug is-${bug.state}`} data-bug={bug.id}>
      <header><span className="bug-state"><Icon name={icon} />{state}</span><small>{BUG_PLACES[bug.place] ?? BUG_PLACES.other}, {dayName(bug.ts)} {clock(bug.ts)}</small>
        <IconButton icon="bin" label="Delete this report" title="Delete" onClick={drop} /></header>
      <p className="bug-words" dir="auto">{bug.text}</p>
      {bug.picture && <Picture id={bug.id} />}
      {reply && <div className="bug-reply"><strong>The team{fresh && <em>New</em>}</strong><p dir="auto">{reply}</p></div>}
    </li>
  );
}
/** Tasveer sirf maangne par aati hai. */
function Picture({ id }: { id: number }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const show = async () => {
    setBusy(true);
    try {
      const { type, data } = await api<{ type: string; data: string }>(`bug-picture?id=${id}`);
      setUrl(URL.createObjectURL(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type })));
    } catch (e) { toast(errorText(e)); }
    setBusy(false);
  };
  return url ? <img className="bug-picture" src={url} alt="Your screenshot" /> : <Button className="set-soft" disabled={busy} onClick={() => void show()}><Icon name="photo" />{busy ? <Doing>Loading</Doing> : 'Show screenshot'}</Button>;
}
