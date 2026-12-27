import { useState, type ReactNode } from 'react';
import { count, limitText, number, sizeText, type Limit } from './facts';
import { api, keyOf } from './server';
import { useData } from './store';
import { Waiting } from './table';
import { Button, Card, Icon, useDesk } from './ui';

type Limits = Record<Limit, number>;
interface Got { now: Limits; own: Limits; chosen: Limit[]; rules: Record<Limit, [number, number]>; lose: { messages: number; files: number; bytes: number } | null }
const MB = 1_048_576;
const DAYS = [1, 3, 7, 14, 30, 60, 90, 180, 365, 0];
const shorter = (from: number, to: number) => to > 0 && (!from || to < from);

/** Sirf owner. Jo na badla ho woh server ki apni (environment wali) hadd par rehta hai. */
export function Settings() {
  const { data, me, ask, run, trouble } = useDesk();
  const { got } = useData<Got>('admin-settings');
  const [draft, setDraft] = useState<Partial<Record<Limit, string | null>>>({}); // null: server ki apni par wapas
  if (!got) return <Card className="flush"><Waiting rows={6} /></Card>;
  const { now, own, chosen, rules } = got;
  const typed = (key: Limit) => { const d = draft[key]; return d === undefined ? String(now[key]) : d === null ? String(own[key]) : d; };
  const value = (key: Limit) => (typed(key).trim() ? Number(typed(key)) : NaN);
  const wrong = (key: Limit) => { const v = value(key); return !Number.isSafeInteger(v) || v < rules[key][0] || v > rules[key][1]; };
  const keys = Object.keys(now) as Limit[];
  const changed = keys.filter((k) => draft[k] !== undefined && (draft[k] === null ? chosen.includes(k) : typed(k).trim() !== String(now[k])));
  const over = !wrong('userMb') && !wrong('storageMb') && value('userMb') > value('storageMb') && (changed.includes('userMb') || changed.includes('storageMb'));
  const fewer = changed.includes('messageDays') && shorter(now.messageDays, value('messageDays'));
  const set = (key: Limit, v: string | null) => setDraft((d) => ({ ...d, [key]: v }));
  const save = async () => {
    let password = '';
    if (fewer) {
      const days = value('messageDays');
      let lose;
      try { ({ lose } = await api<Got>(`admin-settings?days=${days}`)); } catch (e) { return trouble(e); }
      const what = [lose?.messages && count(lose.messages, 'message'), lose?.files && `${count(lose.files, 'file')} (${sizeText(lose.bytes)})`].filter(Boolean).join(' and ');
      const answer = await ask({ title: `Keep messages for only ${count(days, 'day')}?`, yes: what ? 'Delete and save' : 'Save', danger: true, password: true,
        text: what ? `${what} are older than that. They are deleted for everyone as soon as you save, and this cannot be undone.` : `Nothing is that old right now. From now on everything older than ${count(days, 'day')} is deleted for everyone.` });
      if (!answer) return;
      password = answer.password;
    }
    await run(async () => {
      await api('admin-settings', { changes: Object.fromEntries(changed.map((k) => [k, draft[k] === null ? null : value(k)])), ...(password && { authKey: await keyOf(me, password) }) });
      setDraft({});
      return 'Saved. The new limits are in use.';
    });
  };
  const used = Math.max(data.files, data.text), heaviest = data.heaviest[0]?.bytes ?? 0, people = data.counts.all;
  const range = (key: Limit) => `Write a whole number from ${number(rules[key][0])} to ${number(rules[key][1])}.`;
  const row = (key: Limit, title: string, note: string, state: string, control: ReactNode, warning: string | false) => (
    <li key={key} data-limit={key}>
      <div><label htmlFor={`limit-${key}`}>{title}</label><p className="soft">{note}</p>
        {wrong(key) ? <p className="setting-note bad"><Icon name="warn" />{range(key)}</p> : warning && <p className="setting-note"><Icon name="warn" />{warning}</p>}</div>
      <div className="setting-value">{control}<small>{state}</small>
        {(draft[key] === undefined ? chosen.includes(key) : draft[key] !== null && (chosen.includes(key) || value(key) !== own[key])) && <Button kind="link" data-reset={key} onClick={() => { if (chosen.includes(key)) set(key, null); else setDraft(({ [key]: _, ...rest }) => rest); }}>Back to {limitText(key, own[key])}</Button>}</div>
    </li>
  );
  const box = (key: Limit, unit?: string) => <span className="with-unit"><input id={`limit-${key}`} inputMode="numeric" autoComplete="off" aria-invalid={wrong(key)} value={typed(key)} onChange={(e) => set(key, e.target.value.replace(/[^\d]/g, ''))} />{unit}</span>;
  const days = [...new Set([...DAYS, now.messageDays, own.messageDays])].sort((a, b) => (a || Infinity) - (b || Infinity));
  const size = (key: Limit) => (wrong(key) ? '' : `That is ${limitText(key, value(key))}`);
  return (
    <>
      <Card title="Limits" note="They work as soon as you save. The server does not restart.">
        <ul className="settings">
          {row('messageDays', 'How long messages stay', 'Older messages and files are deleted for everyone. Photos on a wall stay.', '', <select id="limit-messageDays" value={typed('messageDays')} onChange={(e) => set('messageDays', e.target.value)}>{days.map((d) => <option key={d} value={d}>{d ? count(d, 'day') : 'Until someone deletes them'}</option>)}</select>,
            fewer && 'This deletes older messages. You see how many before anything happens.')}
          {row('storageMb', 'Space for everyone together', `For files, and the same again for messages. Now in use: ${sizeText(data.files)} of files and ${sizeText(data.text)} of messages.`, size('storageMb'), box('storageMb', 'MB'),
            value('storageMb') * MB < used ? 'More than this is already in use. Nothing is deleted, but nobody can send anything new until there is room.' : data.free !== null && value('storageMb') * MB > used + data.free && `The disk has only ${sizeText(data.free)} free, so it fills up before this limit.`)}
          {row('userMb', 'Space for each person', `For the files they send, and the same again for their messages. The most anyone uses for files now is ${sizeText(heaviest)}.`, size('userMb'), box('userMb', 'MB'),
            over ? 'One person cannot have more space than everyone together.' : value('userMb') * MB < heaviest && 'Someone already uses more. Nothing is deleted, but they cannot send new files until they delete some.')}
          {row('accounts', 'Number of accounts', `There ${people === 1 ? 'is' : 'are'} ${count(people, 'account')} now.`, '', box('accounts'),
            value('accounts') <= people && 'The server is full with this number. Everyone stays, but no new account can be made.')}
        </ul>
        <div className="buttons"><Button id="settings-undo" disabled={!Object.keys(draft).length} onClick={() => setDraft({})}>Undo</Button><Button id="settings-save" kind="main" disabled={!changed.length || over || changed.some(wrong)} onClick={() => void save()}>Save</Button></div>
      </Card>
      <p className="soft foot">Only the owner sees this page. Every change is written in the <a href="#activity">activity log</a>. What you save here counts more than the values the server was started with, also after an update or a restart.</p>
    </>
  );
}
