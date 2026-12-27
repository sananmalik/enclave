// Aik chat ki saari photos, files, voice notes aur links aik jagah: dekhna, kitni jagah li hai, aur chun kar mitana.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { dayName, hue, linkInfo, minutes, sizeText } from '../lib/format';
import { autoOn } from '../lib/auto';
import { inSpans, linksOf, putInOrder, shelfOf, SHELVES, type Filed, type Shelf } from '../lib/library';
import { onDevice, photoUrl, smallPhoto, smallReady, togglePlay, usePlayer } from '../lib/media';
import { onLongPress, toast } from '../lib/motion';
import { codeOf, errorText } from '../lib/net';
import { dropChat, isKept, shelfSize } from '../lib/shelf';
import { useTransfers } from '../lib/transfers';
import { goToMessage, saveFile } from '../state/actions';
import { chooseAll, freeDevice, isMine, leaveLibrary, loadEvery, loadFiles, loadLinks, loadUsage, lookFurther, openLibrary, removeFiles, setOrder, shutLibrary, startChoosing, stopChoosing, tired, toggleChoice, useLibrary, useUsage } from '../state/library';
import { isOwn, personName } from '../state/select';
import { ask, get, set, useApp } from '../state/store';
import type { Item } from '../types';
import { Button, Icon, IconButton, type IconName } from '../ui/basics';
import { Dialog } from '../ui/Dialog';

const NAMES: Record<Shelf, string> = { media: 'Media', files: 'Files', voice: 'Voice', links: 'Links' };
const EMPTY: Record<Shelf, [icon: IconName, title: string, text: string]> = {
  media: ['photo', 'No photos or videos', 'Photos and videos from this chat appear here.'],
  files: ['file', 'No files', 'Documents and other files from this chat appear here.'],
  voice: ['mic', 'No voice notes', 'Voice notes from this chat appear here.'],
  links: ['link', 'No links', 'Links sent in this chat appear here.'],
};
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function Library({ id, root }: { id: string; root: boolean }) {
  const chat = useApp((s) => s.chats.get(id));
  const lib = useLibrary();
  const [tab, setTab] = useState<Shelf>('media');
  const top = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const choosing = !!lib.picked;
  useLayoutEffect(() => {
    openLibrary(id);
    back.current!.closest('dialog')!.scrollTop = 0;
    back.current!.focus({ preventScroll: true });
    return () => shutLibrary(id);
  }, [id]);

  const items = chat?.items;
  const ready = lib.chat === id;
  // Safha khulne ke baad jo aaya woh khuli chat se milta hai: dobara nahi mangwana parta.
  const files = useMemo(() => {
    const had = new Set(lib.files.map((f) => f.item.cid));
    const live = [...items?.values() ?? []].filter((i) => i.id && i.id > lib.start && !had.has(i.cid) && shelfOf(i)).map((item) => ({ item, size: item.content!.file!.size }));
    return putInOrder([...lib.files, ...live], lib.order);
  }, [lib.files, lib.order, lib.start, items]);
  const links = useMemo(() => {
    if (tab !== 'links') return [];
    const every = new Map([...lib.old, ...items?.values() ?? []].map((i) => [i.cid, i] as const));
    return [...every.values()].filter((i) => i.id).sort((a, b) => b.id! - a.id!).flatMap((item) => linksOf(item, location.origin).map((href) => ({ item, href })));
  }, [tab, lib.old, items]);
  const shown = useMemo(() => files.filter((f) => shelfOf(f.item) === tab), [files, tab]);
  const live = files.length - lib.files.length;
  useEffect(() => { if (live > 0) void loadUsage(); }, [live]);

  const isLinks = tab === 'links';
  const [more, busy, failed] = isLinks ? [lib.oldMore, lib.oldBusy, lib.oldFailed] : [lib.more, lib.busy, lib.failed];
  const empty = !(isLinks ? links : shown).length;
  const turnTo = (next: Shelf) => {
    if (next === tab) return;
    stopChoosing();
    setTab(next);
    const el = top.current!;
    const box = el.closest('dialog')!;
    if (box.scrollTop > el.offsetTop - 66) box.scrollTop = el.offsetTop - 66;
  };
  const all = async () => {
    if (isLinks) return chooseAll([...new Map(links.map((l) => [l.item.cid, { item: l.item, size: 0 }])).values()]);
    if (!await loadEvery()) return void toast('Not everything could be loaded. Check your internet and try again.');
    if (useLibrary.getState().picked) setEvery((n) => n + 1);
  };
  const [every, setEvery] = useState(0); // sab aa chuka: agli tasveer mein saari chuni jati hain
  useEffect(() => { if (every) chooseAll(shown); }, [every]);
  if (!chat) return null;
  return (
    <>
      <header className="page-head"><Button ref={back} className="icon" aria-label={root ? 'Close' : 'Back to info'} onClick={leaveLibrary}><Icon name={root ? 'close' : 'back'} /></Button>
        <h2 id="info-title" className="grow cut">{choosing ? 'Select' : 'Photos and files'}</h2>
        {!empty && <Button id="library-choose" className="quiet small-act" onClick={() => (choosing ? void all() : startChoosing())}>{choosing ? 'Select all' : 'Select'}</Button>}
      </header>
      <div className={`settings-page inner library${choosing ? ' choosing' : ''}`}>
        <Usage id={id} />
        <div ref={top} className="library-top">
          <div className="library-tabs" role="tablist" aria-label="What to show" onKeyDown={(e) => {
            const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            const next = step && SHELVES[SHELVES.indexOf(tab) + step];
            if (!next) return;
            e.preventDefault();
            turnTo(next);
            document.getElementById(`library-${next}`)?.focus();
          }}>
            {SHELVES.map((s) => <Button key={s} id={`library-${s}`} role="tab" aria-selected={tab === s} aria-controls="library-list" tabIndex={tab === s ? 0 : -1} onClick={() => turnTo(s)}>{NAMES[s]}</Button>)}
          </div>
        </div>
        <div id="library-list" key={tab} role="tabpanel" aria-labelledby={`library-${tab}`} className="library-list">
          {!isLinks && (!empty || lib.order === 'size') && (
            <div className="filters library-order" role="group" aria-label="Order">
              <Button aria-pressed={lib.order === 'new'} onClick={() => setOrder('new')}>Newest</Button>
              <Button aria-pressed={lib.order === 'size'} onClick={() => setOrder('size')}>Largest</Button>
            </div>
          )}
          {isLinks ? inSpans(links, (l) => l.item.ts).map((s) => (
            <section key={s.name}><h3>{s.name}</h3>{s.list.map((l) => <LinkRow key={`${l.item.cid} ${l.href}`} {...l} choosing={choosing} on={!!lib.picked?.has(l.item.cid)} />)}</section>
          )) : lib.order === 'size' ? <Rows tab={tab} list={shown} among={shown} picked={lib.picked} sizes />
            : inSpans(shown, (f) => f.item.ts).map((s) => <section key={s.name}><h3>{s.name}</h3><Rows tab={tab} list={s.list} among={shown} picked={lib.picked} /></section>)}
          {failed ? <div className="library-note"><p className="hint">{failed}</p><Button className="quiet" onClick={() => void (isLinks ? loadLinks() : loadFiles())}>Try again</Button></div>
            : isLinks && more && tired(lib) ? <div className="library-note"><Button id="library-further" className="quiet" onClick={lookFurther}>Look in older messages</Button></div>
              : ready && more ? <More key={`${tab} ${lib.order}`} busy={busy} load={isLinks ? loadLinks : loadFiles} media={tab === 'media'} bare={empty} />
                : empty && <Nothing tab={tab} />}
        </div>
        {choosing && <PickBar chat={id} links={isLinks} />}
      </div>
    </>
  );
}

function Nothing({ tab }: { tab: Shelf }) {
  const [icon, title, text] = EMPTY[tab];
  return <div className="library-empty"><span className="tile-icon"><Icon name={icon} /></span><strong>{title}</strong><p className="hint">{text}</p></div>;
}

/** Kitni jagah: server par (mera hissa alag, kyun ke sirf wohi sab ke liye mit sakta hai) aur is device par. */
function Usage({ id }: { id: string }) {
  const use = useUsage((s) => s.chats?.find((c) => c.chat === id));
  const known = useUsage((s) => !!s.chats);
  const files = useLibrary((s) => s.files);
  const [here, setHere] = useState(() => shelfSize(id));
  useEffect(() => setHere(shelfSize(id)), [id, files, use]);
  const clear = async () => {
    if (!await ask('Remove the photos and files of this chat from this device? They stay in the chat and load again when you open them.', 'Remove', false)) return;
    dropChat(id);
    setHere(shelfSize(id));
    toast('Removed from this device.');
  };
  const [bytes, mine] = [use?.bytes ?? 0, use?.mine ?? 0];
  return (
    <section id="library-use" className="library-use" aria-busy={!known}>
      <p><strong>{known ? (bytes ? sizeText(bytes) : '0 MB') : '…'}</strong><span>{known && count(use?.files ?? 0, 'file')}</span></p>
      <div className="library-bar" aria-hidden="true"><i style={{ transform: `scaleX(${bytes ? mine / bytes : 0})` }} /></div>
      <p className="library-key"><span>You sent {mine ? sizeText(mine) : 'nothing'}</span><span>Others sent {bytes - mine ? sizeText(bytes - mine) : 'nothing'}</span></p>
      {here.files > 0 && <p className="library-here"><span>{sizeText(here.bytes)} also saved on this device</span><Button id="library-free" className="quiet small-act" onClick={() => void clear()}>Remove</Button></p>}
    </section>
  );
}

/** Neeche pohanchne se pehle agla safha. */
function More({ busy, load, media, bare }: { busy: boolean; load(): Promise<unknown>; media: boolean; bare: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (busy) return;
    const watch = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) void load(); }, { root: el.current!.closest('dialog'), rootMargin: '900px 0px' });
    watch.observe(el.current!);
    return () => watch.disconnect();
  }, [busy, load]);
  return (
    <div ref={el} className={`ghosts library-more${media ? ' library-grid' : ''}`} role="status"><span className="sr">Loading…</span>
      {Array.from({ length: bare ? 9 : 3 }, (_, i) => <i key={i} className={media ? 'cell' : 'row-ghost'} style={{ '--turn': `${i * 0.08}s` } as React.CSSProperties} />)}
    </div>
  );
}

function Rows({ tab, list, among, picked, sizes = false }: { tab: Shelf; list: readonly Filed[]; among: readonly Filed[]; picked: ReadonlyMap<string, Filed> | null; sizes?: boolean }) {
  const order = useRef(among); // kholte waqt ki fehrist: har nayi file par saare khane dobara na banein
  order.current = among;
  const Kind = tab === 'media' ? Shot : tab === 'voice' ? VoiceRow : FileRow;
  return <div className={tab === 'media' ? 'library-grid' : ''}>{list.map((f) => <Kind key={f.item.cid} f={f} choosing={!!picked} on={!!picked?.has(f.item.cid)} sizes={sizes} among={order} />)}</div>;
}
interface RowProps { f: Filed; choosing: boolean; on: boolean; sizes: boolean; among: RefObject<readonly Filed[]> }

/** Der tak dabane se chunna shuru; chunte waqt dabana sirf nishan lagata hai. */
function usePick(el: RefObject<HTMLElement | null>, f: Filed) {
  const now = useRef(f);
  now.current = f;
  const held = useRef(false);
  useEffect(() => {
    const off = new AbortController();
    const node = el.current!;
    node.addEventListener('touchstart', () => { held.current = false; }, { passive: true, capture: true, signal: off.signal });
    onLongPress(node, (e) => { if (e) return; held.current = true; if (useLibrary.getState().picked) toggleChoice(now.current); else startChoosing(now.current); }, off.signal);
    return () => off.abort();
  }, []);
  return (e: React.MouseEvent) => {
    if (!held.current && !useLibrary.getState().picked) return;
    e.preventDefault();
    e.stopPropagation();
    if (held.current) held.current = false; else toggleChoice(now.current);
  };
}
const Mark = ({ on }: { on: boolean }) => <span className={`library-mark${on ? ' on' : ''}`} aria-hidden="true">{on && <Icon name="one" />}</span>;
const whose = (f: Filed) => personName(get(), f.item.from);

// Aik nazar rakhne wala sab khano ke liye. Jo nazar ke qareeb hain unhi ki photo khulti hai, do do kar ke; jo guzar gaye un ka number hi nahi aata.
const eyes = new WeakMap<Element, IntersectionObserver>();
const wanted = new Map<Element, () => Promise<unknown>>();
const work = new WeakMap<Element, () => Promise<unknown>>();
let running = 0;
let scrolled = 0;
/** List chal rahi ho to thehar jao, magar aik second se zyada nahi. */
async function still() {
  for (let n = 0; n < 12 && performance.now() - scrolled < 110; n++) await new Promise((r) => { setTimeout(r, 85); });
}
async function pump() {
  if (running >= 2) return;
  running++;
  for (let n = wanted.size; n; n = wanted.size) {
    await still();
    const [next] = wanted;
    if (!next) break;
    wanted.delete(next[0]);
    await next[1]().catch(() => {});
  }
  running--;
}
function whenNear(el: Element, then: () => Promise<unknown>) {
  const root = el.closest('dialog')!;
  let watch = eyes.get(root);
  if (!watch) {
    root.addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true });
    eyes.set(root, watch = new IntersectionObserver((all) => {
      for (const e of all) if (e.isIntersecting) wanted.set(e.target, work.get(e.target)!); else wanted.delete(e.target);
      void pump();
      void pump();
    }, { root, rootMargin: '300px 0px' }));
  }
  work.set(el, () => { watch.unobserve(el); return then(); });
  watch.observe(el);
  return () => { watch.unobserve(el); wanted.delete(el); };
}

const Shot = memo(function Shot({ f, choosing, on, sizes, among }: RowProps) {
  const el = useRef<HTMLButtonElement>(null);
  const file = f.item.content!.file!;
  const video = f.item.content!.kind === 'video';
  const [url, setUrl] = useState(() => smallReady(file.id!));
  useEffect(() => {
    if (video || url) return; // video ki tasveer message ke andar hi saaf hoti hai
    let gone = false;
    const off = whenNear(el.current!, async () => { if (autoOn(get(), 'photos') || onDevice(file.id!)) { const u = await smallPhoto(file); if (!gone) setUrl(u); } });
    return () => { gone = true; off(); };
  }, [file.id]);
  const pick = usePick(el, f);
  const thumb = file.thumb ? photoUrl(file.thumb) : undefined;
  return (
    <Button ref={el} className={`cell${on ? ' on' : ''}`} data-file={f.item.cid} aria-pressed={choosing ? on : undefined} aria-label={`${video ? 'Video' : 'Photo'}, ${whose(f)}, ${dayName(f.item.ts)}, ${sizeText(f.size)}`} onClickCapture={pick}
      onClick={(e) => set({ viewer: { item: f.item, url: '', from: e.currentTarget, among: among.current!.map((x) => x.item) } })}>
      {(url || thumb) && <img src={url || thumb} alt="" draggable={false} decoding="async" />}
      {video && !(sizes || choosing) && <span className="cell-tag"><Icon name="play" />{minutes(file.seconds || 0)}</span>}
      {(sizes || choosing) && <span className="cell-tag end">{video && <Icon name="play" />}{sizeText(f.size)}</span>}
      {choosing && <Mark on={on} />}
    </Button>
  );
});

const Details = ({ f, first }: { f: Filed; first?: ReactNode }) => <small className="cut">{first ?? sizeText(f.size)} · {whose(f)} · {dayName(f.item.ts)}</small>;
const FileRow = memo(function FileRow({ f, choosing, on }: RowProps) {
  const el = useRef<HTMLButtonElement>(null);
  const pick = usePick(el, f);
  const file = f.item.content!.file!;
  const t = useTransfers((s) => s[file.id!]);
  const busy = t?.stage === 'moving' || t?.stage === 'locking';
  const kind = /\.([a-z0-9]{1,4})$/i.exec(file.name)?.[1]?.toUpperCase();
  return (
    <Button ref={el} className={`library-row${on ? ' on' : ''}`} aria-pressed={choosing ? on : undefined} title={file.name} aria-disabled={busy || undefined} onClickCapture={pick} onClick={() => { if (!busy) void saveFile(file); }}>
      <span className={`library-kind k${hue(kind ?? '')}`}>{kind ?? <Icon name="file" />}</span>
      <span className="row-main"><strong className="cut" dir="auto">{file.name}</strong><Details f={f} first={busy ? `Downloading ${Math.floor((100 * t.got) / (t.total || 1))}%` : undefined} /></span>
      {choosing ? <Mark on={on} /> : <Icon name={isKept(file.id!) ? 'one' : 'save'} />}
    </Button>
  );
});
const VoiceRow = memo(function VoiceRow({ f, choosing, on }: RowProps) {
  const el = useRef<HTMLButtonElement>(null);
  const pick = usePick(el, f);
  const { item } = f;
  const file = item.content!.file!;
  const playing = usePlayer((p) => p.cid === item.cid && p.playing);
  const at = usePlayer((p) => (p.cid === item.cid ? Math.floor(p.at) : 0));
  const play = () => { togglePlay(item.cid, file, item.from)?.catch((e: unknown) => { if (codeOf(e) !== 'stopped') toast(codeOf(e) === 'no_file' ? 'This voice note is no longer on the server.' : errorText(e)); }); };
  return (
    <Button ref={el} className={`library-row${on ? ' on' : ''}`} aria-pressed={choosing ? on : undefined} aria-label={`${playing ? 'Pause' : 'Play'} voice note, ${whose(f)}, ${minutes(file.seconds || 0)}`} onClickCapture={pick} onClick={play}>
      <span className="library-kind"><Icon name={playing ? 'pause' : 'play'} /></span>
      <span className="row-main"><strong className="cut" dir="auto">{whose(f)}</strong><small className="cut">{at ? `${minutes(at)} of ` : ''}{minutes(file.seconds || 0)} · {sizeText(f.size)} · {dayName(item.ts)}</small></span>
      {choosing && <Mark on={on} />}
    </Button>
  );
});
const LinkRow = memo(function LinkRow({ item, href, choosing, on }: { item: Item; href: string; choosing: boolean; on: boolean }) {
  const info = linkInfo(href);
  const plain = href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  return (
    <a className={`library-row${on ? ' on' : ''}`} href={href} target="_blank" rel="noopener noreferrer" title={href} {...(choosing && { role: 'button', 'aria-pressed': on })}
      onClick={(e) => { if (choosing) { e.preventDefault(); toggleChoice({ item, size: 0 }); } }}>
      <span className="library-kind"><Icon name={!info || info.icon === 'copy' ? 'link' : info.icon} /></span>
      <span className="row-main"><strong className="cut" dir="auto">{info?.title ?? plain}</strong><small className="cut" dir="ltr">{info ? `${info.host} · ` : ''}{personName(get(), item.from)} · {dayName(item.ts)}</small></span>
      {choosing && <Mark on={on} />}
    </a>
  );
});

function PickBar({ chat, links }: { chat: string; links: boolean }) {
  const picked = useLibrary((s) => s.picked)!;
  const list = [...picked.values()];
  const bytes = list.reduce((n, f) => n + f.size, 0);
  const show = () => {
    const { cid } = list[0]!.item;
    set({ info: null, settings: null });
    void goToMessage(chat, cid);
  };
  const save = async () => { for (const f of list) await saveFile(f.item.content!.file!); stopChoosing(); };
  return (
    <div id="library-bar" className="library-pick" role="toolbar" aria-label="Selected files">
      <IconButton icon="close" label="Cancel selection" onClick={stopChoosing} />
      <span className="grow" aria-live="polite"><strong>{list.length ? `${list.length} selected` : 'Tap to select'}</strong>{bytes > 0 && <small>{sizeText(bytes)}</small>}</span>
      {list.length === 1 && <IconButton id="library-show" icon="eye" label="Show in chat" title="Show in chat" onClick={show} />}
      {!links && <IconButton id="library-save" icon="save" label="Save" title="Save" disabled={!list.length} onClick={() => void save()} />}
      <IconButton id="library-delete" icon="bin" className="danger" label="Delete" title="Delete" disabled={!list.length} onClick={() => set({ clearing: { chat, list, links } })} />
    </div>
  );
}

/** Mitane ke raste, har aik ka anjaam saaf likha hua. Upar wala Library ke baghair bhi khulta hai (App.tsx). */
export function Clearing() {
  const what = useApp((s) => s.clearing);
  return (
    <Dialog id="clearing" className="sheet bottom" labelledby="clearing-title" open={!!what} onClose={() => set({ clearing: null })}>
      {what && <Choices {...what} links={!!what.links} />}
    </Dialog>
  );
}
const Choice = ({ icon, title, note, danger, ...rest }: { id: string; icon: IconName; title: string; note: string; danger?: boolean; onClick(): void }) => (
  <Button className={`choice${danger ? ' danger' : ''}`} {...rest}><Icon name={icon} /><span><strong>{title}</strong><small>{note}</small></span></Button>
);
function Choices({ chat, list, links }: { chat: string; list: readonly Filed[]; links: boolean }) {
  const [step, setStep] = useState<{ done: number; of: number } | null>(null);
  const mine = list.filter(isMine);
  const kept = list.filter((f) => f.item.content?.file?.id && isKept(f.item.content.file.id));
  const sum = (l: readonly Filed[]) => l.reduce((n, f) => n + f.size, 0);
  const noun = links ? 'message' : 'item';
  const worded = !links && list.some((f) => f.item.content?.text);
  const close = () => set({ clearing: null });
  const own = isOwn(chat);
  const run = async (everyone: boolean) => {
    const of = everyone ? mine.length : list.length;
    setStep({ done: 0, of });
    try {
      const done = await removeFiles(chat, list, everyone, (n) => setStep({ done: n, of }));
      toast(`${count(done, noun)} deleted${everyone && !own ? ' for everyone' : ''}.`);
    } catch (e) { toast(errorText(e)); }
    if (get().clearing?.list === list) close();
  };
  const free = () => { freeDevice(kept); close(); stopChoosing(); void loadUsage(); toast('Removed from this device.'); };
  return (
    <div className="clearing">
      <h2 id="clearing-title">Delete {count(list.length, noun)}?</h2>
      {step ? <div className="clearing-step" role="status"><p>Deleting {step.done} of {step.of}</p><div className="library-bar"><i style={{ transform: `scaleX(${step.done / step.of})` }} /></div></div> : (
        <>
          <p className="hint">{links ? 'The whole message is deleted, not only the link.' : `${sizeText(sum(list))} in total.${worded ? ' Text sent with them is deleted too.' : ''}`}</p>
          {mine.length > 0 && <Choice id="clear-all" icon={own ? 'bin' : 'group'} danger title={own ? 'Delete' : mine.length === list.length ? 'Delete for everyone' : `Delete the ${mine.length} you sent, for everyone`}
            note={links ? (own ? 'Gone from all your devices.' : 'Nobody in the chat can read it any more.') : `Gone ${own ? 'from all your devices' : 'for the whole chat'}. Frees ${sizeText(sum(mine))} on the server.`} onClick={() => void run(true)} />}
          {!own && <Choice id="clear-mine" icon="bin" danger title="Delete for me" note={links ? 'Others in the chat still see it.' : 'Others in the chat still see them, so the server keeps them.'} onClick={() => void run(false)} />}
          {kept.length > 0 && <Choice id="clear-device" icon="save" title="Remove from this device only" note={`Stays in the chat. Frees ${sizeText(sum(kept))} here.`} onClick={free} />}
          <Button ref={(el) => el?.setAttribute('autofocus', '')} className="choice" onClick={close}><Icon name="close" /><span><strong>Cancel</strong></span></Button>
        </>
      )}
    </div>
  );
}
