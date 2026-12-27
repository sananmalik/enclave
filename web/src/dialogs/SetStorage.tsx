// Settings > Storage and data: kitni jagah, kahan, aur kya khud utarna hai.
import { useEffect, useState } from 'react';
import { sizeText } from '../lib/format';
import { photoQuality } from '../lib/local';
import { toast } from '../lib/motion';
import { emptyShelf, MOST, shelfSize } from '../lib/shelf';
import { dropPages, keptSize } from '../state/keep';
import { useUsage } from '../state/library';
import { peer, photoOf, titleOf } from '../state/select';
import { ask, set, useApp, useMe } from '../state/store';
import { Avatar, Button, Icon } from '../ui/basics';
import { QualityPicker } from '../ui/Quality';
import { Fact, Group, Opt } from '../ui/Set';
import { AutoDownload } from './AutoDownload';

const TOP = 4;
/** Meri kul jagah, aur kaun si chat kitni leti hai: dabane par us ki files, wahin se mitane ke liye. */
function Chats() {
  const { chats, used, most } = useUsage();
  const all = useApp((s) => s.chats);
  const known = useApp((s) => s.people);
  const me = useMe();
  const [every, setEvery] = useState(false);
  if (!chats) return null;
  const rows = chats.flatMap((u) => { const chat = all.get(u.chat); return chat ? [{ chat, bytes: u.bytes }] : []; });
  const s = { me, people: known };
  return (
    <>
      <section className="set-hero k7 space">
        <div><strong id="quota">{used ? sizeText(used) : '0 MB'} <small>of {sizeText(most).replace('.0', '')} used</small></strong>
          <span className="space-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, used / (most || 1))})` }} /></span>
          <p>Photos and files you sent, kept on the server.</p></div>
      </section>
      <Group id="chat-storage" title="Files in your chats" note={rows.length ? 'Open a chat to see and delete its photos, files and links.' : undefined}>
        {!rows.length && <Fact icon="folder" tone={255} note="Photos and files from your chats are listed here">Nothing yet</Fact>}
        {(every ? rows : rows.slice(0, TOP)).map(({ chat, bytes }) => (
          <Button key={chat.id} className="opt" data-use={chat.id} onClick={() => set({ info: { view: 'library', chat: chat.id, root: true } })}>
            <Avatar photo={photoOf(s, chat)} seed={chat.id} face={peer(s, chat)?.username} group={chat.kind === 'group'} className="small" /><span className="opt-words"><strong className="cut" dir="auto">{titleOf(s, chat)}</strong><small>{sizeText(bytes)}</small></span><Icon name="back" className="out" />
          </Button>
        ))}
        {rows.length > TOP && !every && <Opt icon="down" tone={255} end={null} onClick={() => setEvery(true)}>Show all {rows.length} chats</Opt>}
      </Group>
    </>
  );
}

export function Storage() {
  const server = useApp((s) => s.server);
  const [size, setSize] = useState<{ chats: number; bytes: number } | null>(null);
  const [quality, setQuality] = useState(photoQuality.get);
  const [files, setFiles] = useState(shelfSize);
  const clearFiles = async () => {
    if (!await ask('Clear the photos, videos and files saved on this device? They stay in your chats and load again when you open them.', 'Clear')) return;
    emptyShelf();
    setFiles(shelfSize());
    toast('Saved photos and files cleared from this device.');
  };
  const measure = () => keptSize().then(setSize, () => {}); // private window mein yeh jagah hoti hi nahi
  useEffect(() => { void measure(); }, []);
  const clear = async () => {
    if (!await ask('Clear the chats saved on this device? Nothing is deleted from your account. Until you open a chat again with internet, it cannot be read offline.', 'Clear')) return;
    try {
      await dropPages();
      toast('Saved chats cleared from this device.');
    } catch { toast('The saved chats could not be cleared. Try again.'); }
    await measure();
  };
  return (
    <>
      <Chats />
      <Group title="On this device" note={`Kept encrypted, so that Enclave opens quickly and works offline. Up to ${MOST / 1048576} MB of photos and files, then the oldest are removed. View-once photos are never kept.`}>
        <Fact id="kept" icon="save" tone={155} note={size ? (size.chats ? sizeText(size.bytes) : 'None') : ' '} end={<Button id="clear-kept" className="set-soft" disabled={!size?.chats} onClick={() => void clear()}>Clear</Button>}>Chats for offline reading</Fact>
        <Fact id="kept-files" icon="photo" tone={300} note={files.files ? sizeText(files.bytes) : 'None'} end={<Button id="clear-files" className="set-soft" disabled={!files.files} onClick={() => void clearFiles()}>Clear</Button>}>Photos, videos and files</Fact>
      </Group>
      <Group id="photo-quality" title="Photos and videos you send"><QualityPicker value={quality} onPick={(q) => { photoQuality.set(q); setQuality(q); }} /></Group>
      <AutoDownload />
      <Group title="On the server">
        <Fact id="ttl" icon="clock" tone={60} note={server.ttlDays ? `Deleted automatically after ${server.ttlDays} days` : 'Kept until you delete them'}>Messages</Fact>
        <Fact icon="file" tone={255} note={sizeText(server.maxFile)}>Largest file you can send</Fact>
      </Group>
    </>
  );
}
