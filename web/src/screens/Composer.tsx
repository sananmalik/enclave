import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { minutes } from '../lib/format';
import { centre, hasMouse, move } from '../lib/motion';
import type { Chat } from '../types';
import { editLast, openCamera, sendTyping, SLOW, stoppedTyping, toggleHush } from '../state/actions';
import { STICKERS, type StickerId } from '../lib/stickers';
import { Sticker } from '../ui/Sticker';
import { canWrite, offerFiles, sendSticker, sendText } from '../state/outbox';
import { CANCEL_AT, finishRecording, holdToRecord, LIMIT, pauseRecording, record, resumeRecording, togglePreview, useMeter } from '../state/recorder';
import { membersOf, personName, previewIn } from '../state/select';
import { emptyDraft, endEdit, get, patchDraft, set, useApp } from '../state/store';
import { halfWritten } from '../lib/mention';
import { Button, Face, Icon, IconButton } from '../ui/basics';
import { EmojiPicker, warmEmoji } from '../ui/EmojiPicker';
import { Callers, choicesFor, written, type Choice } from './Mention';

const TWO_LINES = 56; // aik satar 28 hai, upar neeche 14

export function Composer({ chat, blocked }: { chat: Chat; blocked: boolean }) {
  const { text, reply, edit } = useApp((s) => s.drafts.get(chat.id) ?? emptyDraft);
  const about = useApp((s) => (reply ? personName(s, reply.from) : ''));
  const recording = useApp((s) => !!s.recording);
  const emoji = useApp((s) => s.emoji);
  const hushed = useApp((s) => !!s.hush[chat.id]);
  const me = useApp((s) => s.me?.username);
  const slowed = chat.kind === 'group' && chat.slow > 0 && chat.owner !== me && !chat.admins.includes(me ?? '');
  const box = useRef<HTMLTextAreaElement>(null);
  const mouse = useRef(false);
  const last = useRef({ length: 0, line: Infinity, tall: 0 }); // pichhli likhai kitni lambi thi, aur khaali khane ki unchai
  const group = chat.kind === 'group';
  // @ ke baad jo likha ja raha hai; null = koi naam nahi likha ja raha
  const [word, setWord] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const members = useApp((s) => s.me && group && word !== null ? s.people : null) && membersOf(get(), chat);
  const choices = members && word !== null && !blocked ? choicesFor(members, get().me!.username, word) : [];
  const listen = () => {
    const t = box.current!;
    const next = group && t.selectionStart === t.selectionEnd ? halfWritten(t.value.slice(0, t.selectionStart)) : null;
    if (next !== word) { setWord(next); setAt(0); }
  };
  const call = (c: Choice) => {
    const t = box.current!;
    const name = written(c, members || []);
    const end = t.selectionStart;
    t.setRangeText(name, end - (word?.length ?? 0) - 1, t.value[end] === ' ' ? end + 1 : end, 'end');
    patchDraft(chat.id, { text: t.value });
    setWord(null);
    t.focus();
  };

  // Likha hua browser khud sambhalta hai (Urdu keyboard aur autocorrect na tootein); hum sirf bahar se aayi tabdeeli lagate hain.
  useLayoutEffect(() => {
    const t = box.current!;
    const outside = t.value !== text;
    if (outside) t.value = text;
    // Poora naapna mehnga hai (lambi chat ka layout bhi dobara banta hai): sirf tab jab likhai khane se bahar ho, ya pehle se kam hui ho.
    const less = text.length < last.current.length;
    last.current.length = text.length;
    // Do satrein hui: likhai poori chaurai le leti hai, buttons neeche (.box[data-tall]). Wapsi sirf tab jab likhai us se bhi kam ho jaye: warna aik harf par baar baar badalta.
    const room = t.parentElement!;
    const back = last.current.tall > 0 && text.length < last.current.tall;
    if (back) { last.current.tall = 0; delete room.dataset.tall; }
    if (!back && !outside && t.style.height && t.scrollHeight <= t.clientHeight && !(less && t.clientHeight > last.current.line)) return;
    t.style.height = 'auto';
    if (!last.current.tall && t.scrollHeight > TWO_LINES) { last.current.tall = text.length; room.dataset.tall = ''; }
    const high = Math.min(t.scrollHeight, 132);
    if (high) last.current.line = Math.min(last.current.line, high);
    t.style.height = `${high}px`;
  }, [text, recording]);
  const shown = useApp((s) => s.current === chat.id);
  useLayoutEffect(() => { if (shown && hasMouse()) box.current!.focus(); }, [shown]);

  const submit = () => {
    const t = box.current!;
    const written = t.value.trim();
    if (!written || blocked || canWrite()?.id !== chat.id) return; // chat abhi khul rahi ho to likha hua zaya na ho
    t.value = '';
    setWord(null);
    stoppedTyping();
    void sendText(written);
    if (hasMouse()) t.focus(); // button ghaib ho jata hai, focus us ke sath na jaye
  };
  const insert = (e: string) => {
    const t = box.current!;
    t.setRangeText(e, t.selectionStart, t.selectionEnd, 'end');
    patchDraft(chat.id, { text: t.value });
  };
  /** Ctrl B, Ctrl I: chune hue lafzon ke gird nishan. Dobara dabane par hat jata hai. */
  const wrap = (sign: '*' | '_') => {
    const t = box.current!;
    const { selectionStart: from, selectionEnd: to, value } = t;
    const on = value[from - 1] === sign && value[to] === sign;
    if (on) t.setRangeText(value.slice(from, to), from - 1, to + 1, 'select');
    else {
      t.setRangeText(sign + value.slice(from, to) + sign, from, to);
      t.setSelectionRange(from + 1, to + 1);
    }
    patchDraft(chat.id, { text: t.value });
  };
  const hasText = !!text.trim();
  const about2 = edit ?? reply;
  const strip = about2 && (
      <div id="context" className="context">
        {edit ? <Icon name="edit" /> : <Face username={reply!.from} />}
        <div><strong id="context-title">{edit ? 'Editing message' : about}</strong><span id="context-text" dir="auto">{previewIn(get(), chat, about2.content)}</span></div>
        <IconButton id="context-close" icon="close" label="Cancel" onClick={() => (edit ? endEdit(chat.id) : patchDraft(chat.id, { reply: null }))} />
      </div>
  );
  return (
    <>
      {(hushed || slowed) && (
        <div id="send-notes" className="send-notes">
          {hushed && <span className="chip">🔕 Sending without sound<IconButton icon="close" label="Turn off silent sending" onClick={() => toggleHush(chat.id)} /></span>}
          {slowed && <span className="chip">⏱ Slow mode: one message every {SLOW.find(([s]) => s === chat.slow)?.[1] ?? `${chat.slow} s`}</span>}
        </div>
      )}
      {emoji && <Tray onPick={insert} onSticker={(id) => { set({ emoji: false }); if (!blocked) sendSticker(chat.id, id); }} />}
      {choices.length > 0 && !recording && <Callers chat={chat} list={choices} at={Math.min(at, choices.length - 1)} onPick={call} onAim={setAt} />}
      <form id="composer" className="composer" hidden={recording} onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="box">
          {!recording && strip}
          <IconButton id="emoji-open" icon="smile" label="Emoji and stickers" title="Emoji and stickers" aria-expanded={emoji} onPointerEnter={() => { warmEmoji().catch(() => {}); }} onClick={() => set({ emoji: !get().emoji })} />
          <textarea id="text" ref={box} rows={1} maxLength={8000} dir="auto" placeholder={reply ? 'Reply' : 'Message'} aria-label="Message" disabled={blocked}
            aria-autocomplete={group ? 'list' : undefined} aria-controls={choices.length ? 'mention-list' : undefined} aria-activedescendant={choices.length ? `mention-${Math.min(at, choices.length - 1)}` : undefined}
            onSelect={listen} onBlur={() => setWord(null)}
            onInput={(e) => {
              const { value } = e.currentTarget;
              patchDraft(chat.id, { text: value });
              if (value.trim()) sendTyping('text');
              listen();
            }}
            onKeyDown={(e) => {
              if (choices.length && !e.nativeEvent.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey) {
                const now = Math.min(at, choices.length - 1);
                const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
                if (by) { e.preventDefault(); return setAt((now + by + choices.length) % choices.length); }
                if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') { e.preventDefault(); return call(choices[now]!); }
                if (e.key === 'Escape') { e.preventDefault(); return setWord(null); }
              }
              // Computer par Enter bhejta hai; phone par Enter nayi line banata hai.
              if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyB' || e.code === 'KeyI')) { e.preventDefault(); return wrap(e.code === 'KeyB' ? '*' : '_'); }
              if (e.key === 'ArrowUp' && !e.currentTarget.value && !e.altKey && !edit && !blocked && editLast(chat)) return e.preventDefault();
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && hasMouse()) { e.preventDefault(); submit(); }
            }}
            onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); offerFiles(e.clipboardData.files); } }} />
          <IconButton id="attach" icon="clip" label="Attach a photo or file"
            onClick={(e) => set({ sheet: { menu: 'attach', at: e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : centre(e.currentTarget) } })} />
          {!hasText && !edit && <IconButton id="camera-open" icon="camera" label="Take a photo" title="Take a photo" disabled={blocked} onClick={() => { if (canWrite()) openCamera('chat'); }} />}
        </div>
        <button id="send" className="primary send" aria-label="Send" hidden={!hasText && !edit}><Icon name="send" /></button>
        <Button id="mic" className="primary send" aria-label="Record a voice note" title="Record a voice note" hidden={hasText || !!edit} onContextMenu={(e) => e.preventDefault()}
          // Daba kar bolna sirf ungli se. Mouse aur keyboard: aik click, phir haath khali.
          onPointerDown={(e) => { mouse.current = e.pointerType === 'mouse'; if (!mouse.current && e.button === 0 && !blocked) holdToRecord(e.pointerId, e.clientX, e.clientY, e.pointerType === 'touch'); }} onClick={(e) => { if (mouse.current || !e.detail) void record(); }}><Icon name="voice" /></Button>
      </form>
      {recording && <Recording strip={strip} />}
    </>
  );
}

/** Likhne ke khane ke upar: emoji likhai mein jata hai, sticker seedha chala jata hai. */
let tab: 'emoji' | 'stickers' = 'emoji'; // agli dafa wohi khule
function Tray({ onPick, onSticker }: { onPick(e: string): void; onSticker(id: StickerId): void }) {
  const [now, setNow] = useState(tab);
  const go = (to: typeof tab) => { tab = to; setNow(to); };
  // Bahar kahin bhi click par band. pointerdown nahi: tab panel hatne se cheezein khisak jatin aur click ghalat jagah lagta.
  useEffect(() => {
    const outside = (e: MouseEvent) => {
      if (e.target instanceof Element && !e.target.closest('#emoji, #emoji-open, #text, #send')) set({ emoji: false });
    };
    document.addEventListener('click', outside, true);
    return () => document.removeEventListener('click', outside, true);
  }, []);
  return (
    <div className="tray-at"><div id="emoji" className="tray">
      <div className="filters" role="group" aria-label="Emoji or stickers">
        <Button aria-pressed={now === 'emoji'} onClick={() => go('emoji')}>Emoji</Button>
        <Button id="stickers-open" aria-pressed={now === 'stickers'} onClick={() => go('stickers')}>Stickers</Button>
      </div>
      {now === 'emoji' ? <EmojiPicker onPick={onPick} />
        : <div className="stickers">{(Object.keys(STICKERS) as StickerId[]).map((id) => <Button key={id} title={STICKERS[id]} onClick={() => onSticker(id)}><Sticker id={id} /></Button>)}</div>}
    </div></div>
  );
}

function Recording({ strip }: { strip: ReactNode }) {
  const { seconds, levels, paused, hearing, hold } = useMeter();
  const send = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!hold && hasMouse()) send.current?.focus({ preventScroll: true }); }, [!hold]); // Enter seedha bhej de
  if (hold) return <Holding strip={strip} seconds={seconds} levels={levels} left={hold.left} />;
  return (
    <div id="recording" className={`composer recording${paused ? ' paused' : ''}`}>
      <div className="box">
        {strip}
        <IconButton id="rec-cancel" className="danger" icon="bin" label="Discard recording" onClick={() => void finishRecording(false)} />
        <span className="rec-dot" aria-hidden="true" />
        <span id="rec-time" className={`rec-time${seconds > LIMIT - 60 ? ' late' : ''}`} role="timer">{minutes(seconds)}</span>
        {paused && <IconButton id="rec-listen" icon={hearing ? 'pause' : 'play'} label={hearing ? 'Stop listening' : 'Listen to the recording'} title={hearing ? 'Stop' : 'Listen'} onClick={() => void togglePreview()} />}
        <span id="rec-wave" className="rec-wave" aria-hidden="true">{levels.map((l) => <Bar key={l.n} level={l.level} />)}</span>
        {paused
          ? <IconButton id="rec-resume" className="rec-toggle" icon="mic" label="Continue recording" title="Continue recording" onClick={resumeRecording} />
          : <IconButton id="rec-pause" className="rec-toggle" icon="pause" label="Pause recording" title="Pause" onClick={pauseRecording} />}
      </div>
      <Button id="rec-send" ref={send} className="primary send" aria-label="Send voice note" title="Send" onClick={() => { if (useMeter.getState().seconds >= 0.7) void finishRecording(true); /* mic par double click: abhi shuru hui recording na jaye */ }}><Icon name="send" /></Button>
    </div>
  );
}
/** Ungli mic par hai: baayein khiskana = radd, upar = haath chhor kar bolna. */
function Holding({ strip, seconds, levels, left }: { strip: ReactNode; seconds: number; levels: { n: number; level: number }[]; left: number }) {
  return (
    <div id="recording" className="composer recording holding" style={{ '--left': `${-Math.min(left, CANCEL_AT)}px`, '--stay': 1 - Math.min(1, left / CANCEL_AT) } as React.CSSProperties}>
      <div className="box">
        {strip}
        <span className="rec-dot" aria-hidden="true" />
        <span id="rec-time" className="rec-time" role="timer">{minutes(seconds)}</span>
        <span className="rec-wave" aria-hidden="true">{levels.map((l) => <Bar key={l.n} level={l.level} />)}</span>
        <span className="slide-off"><Icon name="back" />Slide to cancel</span>
      </div>
      <span className="hold-lock" aria-hidden="true"><Icon name="lock" /><Icon name="down" className="up" /></span>
      <span className="primary send hold-mic"><Icon name="voice" /></span>
    </div>
  );
}
function Bar({ level }: { level: number }) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => { move(ref.current, [{ transform: 'scaleY(.1)' }, { transform: 'none' }], { duration: 180 }); }, []);
  return <i ref={ref} style={{ height: Math.round(Math.min(1, level * 2.2) * 30) }} />;
}
