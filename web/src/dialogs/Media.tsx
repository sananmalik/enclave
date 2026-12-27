// Bhejne se pehle dekhna, aur ek dafa wali photo.
import { useEffect, useRef, useState } from 'react';
import { sizeText } from '../lib/format';
import { photoQuality, sharp, type Quality } from '../lib/local';
import { readyPhoto } from '../lib/media';
import { hasMouse } from '../lib/motion';
import { videoSize, type Shape as VideoShape } from '../lib/size';
import { whenText } from '../screens/Message';
import { closeOnce, openCamera } from '../state/actions';
import { sendFiles } from '../state/outbox';
import { isOwn, personName, tintOf, titleOf } from '../state/select';
import { get, set, useApp } from '../state/store';
import { Button, Icon, IconButton } from '../ui/basics';
import { Dialog } from '../ui/Dialog';
import { QUALITY_NAMES, QualityPicker } from '../ui/Quality';
import { BLANK, type Edit } from '../lib/edit';
import { editor, PhotoEdit, TOOLS, type Tool } from './PhotoEdit';

export function Preview() {
  const files = useApp((s) => s.preview);
  return (
    <Dialog id="preview" className="bottom packing" labelledby="preview-title" open={!!files} onClose={() => { if (editor.leave) editor.leave(); else set({ preview: null }); }}>
      {files && <Chosen files={files} />}
    </Dialog>
  );
}
/** Jo bhejna hai woh usi kamre mein rakha jata hai jahan jana hai. */
function Chosen({ files: given }: { files: File[] }) {
  const [caption, setCaption] = useState(() => get().said);
  useEffect(() => set({ said: '' }), []);
  const [files, setFiles] = useState(given);
  const [at, setAt] = useState(0);
  const [once, setOnce] = useState(false);
  const [quality, setQuality] = useState(photoQuality.get); // sirf is dafa ke liye; hamesha ke liye Settings > Storage
  const [picking, setPicking] = useState(false);
  const weight = useWeight(files, quality);
  const photos = files.every((f) => f.type.startsWith('image/')); // ek dafa sirf photos ke liye
  const [chat] = useState(() => { const s = get(); return s.chats.get(s.current!)!; });
  const title = useApp((s) => titleOf(s, chat));
  const words = useRef<HTMLInputElement>(null);
  useEffect(() => { if (hasMouse()) words.current!.focus(); }, []); // phone par keyboard photo ko dhaanp leta
  // Dabba khula hai aur camera se aik aur photo aayi: caption aur baqi chunao apni jagah rahein.
  const had = useRef(given);
  useEffect(() => {
    const more = given.filter((f) => !had.current.includes(f));
    had.current = given;
    if (!more.length) return;
    setFiles([...files, ...more]);
    setAt(files.length);
  }, [given]);
  const urls = useUrls(files);
  const [editing, setEditing] = useState<{ file: File; tool: Tool } | null>(null);
  const made = useRef(new WeakMap<File, { from: File; edit: Edit }>()).current; // badli hui photo kis se bani: dobara kholo to sab kuch wahin, undo ke qabil
  const shown = files[Math.min(at, files.length - 1)]!;
  const [shape, setShape] = useState<Shape | null>(null); // jo video samne chal rahi hai
  const video = useVideoSize(shown, shape, sharp(quality));
  const url = urls.get(shown);
  const send = async () => {
    set({ preview: null });
    await sendFiles(chat.id, files, caption.trim(), once && photos, quality);
  };
  const drop = (f: File) => {
    if (files.length === 1) return set({ preview: null });
    setFiles(files.filter((x) => x !== f));
    if (files.indexOf(f) < at) setAt(at - 1);
  };
  // Badli hui photo asal ki jagah: caption, quality aur baqi files wahin rehti hain.
  if (editing) {
    const was = made.get(editing.file);
    return <PhotoEdit file={was?.from ?? editing.file} begin={was?.edit ?? BLANK} tool={editing.tool} onCancel={() => setEditing(null)} onDone={(next, edit) => {
      if (edit !== BLANK) made.set(next, { from: was?.from ?? editing.file, edit });
      setFiles((all) => all.map((f) => (f === editing.file ? next : f)));
      setEditing(null);
    }} />;
  }
  return (
    <div className={`chosen k${tintOf(get(), chat.id)}`}>
      <header className="dialog-head"><h2 id="preview-title"><span className="cut">Send to {title}</span>{files.length > 1 && <small>{files.length} {photos ? 'photos' : 'files'}</small>}</h2>{photos && <IconButton id="preview-more" icon="camera" label="Take another photo" title="Take another photo" onClick={() => openCamera('chat')} />}<IconButton icon="close" label="Cancel" data-close onClick={() => set({ preview: null })} /></header>
      <div id="preview-body" className="preview-body">
        {url && shown.type.startsWith('image/') ? <img key={url} src={url} alt="" /> : url ? <video key={url} src={url} controls onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth && Number.isFinite(v.duration)) setShape({ file: shown, w: v.videoWidth, h: v.videoHeight, seconds: v.duration, size: shown.size }); }} />
          : <p><Icon name="file" /><strong>{shown.name}</strong>{sizeText(shown.size)}</p>}
        {url && changeable(shown) && <div id="preview-tools" className="preview-tools" role="toolbar" aria-label="Edit photo">{TOOLS.map(([tool, icon, name]) => <IconButton key={tool} id={`preview-${tool}`} icon={icon} label={name} title={name} onClick={() => setEditing({ file: shown, tool })} />)}</div>}
      </div>
      {files.length > 1 && (
        <ul className="strip">
          {files.map((f, i) => (
            <li key={i + f.name}>
              <Button aria-label={f.name} aria-current={f === shown || undefined} onClick={() => setAt(i)}>
                {f.type.startsWith('image/') && urls.has(f) ? <img src={urls.get(f)} alt="" /> : <Icon name={f.type.startsWith('video/') ? 'video' : 'file'} />}</Button>
              <Button className="strip-out" aria-label={`Do not send ${f.name}`} onClick={() => drop(f)}><Icon name="close" /></Button>
            </li>
          ))}
        </ul>
      )}
      {files.some((f) => changeable(f) || isVideo(f)) && <>
        <Button id="quality-open" className="quality-open" aria-expanded={picking} onClick={() => setPicking(!picking)}>
          <Icon name="photo" /><span>{QUALITY_NAMES[quality]}</span><small id="preview-size" className={video?.bad ? 'bad' : ''} role="status">{video ? video.text : weight ? (weight.after < weight.before * 0.95 ? `${sizeText(weight.after)}, was ${sizeText(weight.before)}` : sizeText(weight.after)) : 'Checking size…'}</small><Icon name="down" className={picking ? 'up' : ''} /></Button>
        {picking && <QualityPicker value={quality} onPick={setQuality} />}
      </>}
      <div className="chosen-foot">
        <input id="caption" ref={words} maxLength={2000} dir="auto" placeholder="Caption" aria-label="Caption" autoComplete="off" value={caption} onChange={(e) => setCaption(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing) void send(); }} />
        {photos && !isOwn(chat.id) && <Button id="preview-once" className="once-switch" aria-pressed={once} aria-label="View once" title="Each person can open it one time" onClick={() => setOnce(!once)}><Icon name="once" /><span>View once</span></Button>}
        <Button id="preview-send" className="primary send" aria-label="Send" onClick={() => void send()}><Icon name="send" /></Button>
      </div>
    </div>
  );
}

/** Har photo aur video ka dikhane wala pata. Nayi file (jaise badli hui photo) ka naya, hati hui ka band. */
function useUrls(files: readonly File[]): ReadonlyMap<File, string> {
  const kept = useRef(new Map<File, string>());
  const urls = kept.current;
  for (const f of files) if (/^(image|video)\//.test(f.type) && !urls.has(f)) urls.set(f, URL.createObjectURL(f));
  useEffect(() => {
    for (const [f, u] of urls) if (!files.includes(f)) { URL.revokeObjectURL(u); urls.delete(f); }
  }, [files]);
  useEffect(() => () => { for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); }, []);
  return urls;
}
const isVideo = (f: File) => f.type.startsWith('video/');
const changeable = (f: File) => f.type.startsWith('image/') && f.type !== 'image/gif';
/** Chuni hui photos ka asal wazan, pehle aur baad. Aik aik kar ke banti hain, taake phone ki yaad na bhare. */
function useWeight(files: readonly File[], quality: Quality) {
  const [weight, setWeight] = useState<{ before: number; after: number } | null>(null);
  useEffect(() => {
    let off = false;
    setWeight(null);
    void (async () => {
      const sum = { before: 0, after: 0 };
      for (const f of files.filter(changeable)) {
        const size = await readyPhoto(f, quality, get().server.maxFile).then((p) => p.blob.size, () => f.size);
        if (off) return;
        sum.before += f.size;
        sum.after += size;
      }
      setWeight(sum);
    })();
    return () => { off = true; };
  }, [files, quality]);
  return weight;
}
interface Shape extends VideoShape { file: File }
/** Samne wali video bhej kar taqreeban kitni rahegi. Asal size banne ke baad hi pata chalta hai. */
function useVideoSize(file: File, shape: Shape | null, hd: boolean): { text: string; bad?: boolean } | null {
  const max = useApp((s) => s.server.maxFile);
  if (!isVideo(file)) return null;
  if (shape?.file !== file) return { text: sizeText(file.size) };
  const to = videoSize(shape, hd, max);
  return to === null ? { text: 'This video is too long to send', bad: true } : { text: to < file.size * 0.95 ? `about ${sizeText(to)}, was ${sizeText(file.size)}` : sizeText(file.size) };
}

/** Ek dafa wali photo: na save, na agli pichhli. App peeche jate hi band. */
export function OnceViewer() {
  const shown = useApp((s) => s.once);
  const name = useApp((s) => (s.once ? personName(s, s.once.item.from) : ''));
  useEffect(() => {
    if (!shown) return;
    const hide = () => { if (document.hidden) closeOnce(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [shown]);
  return (
    <Dialog id="once-viewer" className="viewer" label="View-once photo" outside={false} open={!!shown} onClose={closeOnce}>
      {shown && (
        <>
          <div className="bar"><IconButton icon="close" label="Close" onClick={closeOnce} /><span className="grow cut">{name}, {whenText(shown.item.ts)}</span></div>
          <div className="stage once"><img src={shown.url} alt="Photo" draggable={false} onContextMenu={(e) => e.preventDefault()} /></div>
          <footer>{shown.item.content?.text && <p dir="auto">{shown.item.content.text}</p>}<p className="once-note">You can only see this photo now. After you close it, it cannot be opened again.</p></footer>
        </>
      )}
    </Dialog>
  );
}
