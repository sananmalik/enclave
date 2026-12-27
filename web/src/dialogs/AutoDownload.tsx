// Settings > Storage and data: kaun si cheezein chat mein khud utarni hain.
import { AUTO_KINDS, type AutoKind } from '../lib/auto';
import { lessData } from '../lib/local';
import { setAuto } from '../state/auto';
import { set, useApp } from '../state/store';
import { Group, Toggle } from '../ui/Set';
import type { IconName } from '../ui/basics';

const KINDS: Record<AutoKind, [IconName, number, string]> = {
  photos: ['photo', 300, 'Photos'],
  videos: ['video', 25, 'Videos'],
  voice: ['mic', 185, 'Voice notes'],
  files: ['file', 255, 'Documents and other files'],
};

export function AutoDownload() {
  const auto = useApp((s) => s.auto);
  const less = useApp((s) => s.lessData);
  return (
    <Group id="auto-download" title="Download automatically" note={less
      ? 'Paused, because "Use less data" is on. Turn it off to choose.'
      : 'What is switched off loads only when you tap it. This applies to the chats you open, and to this device only. View-once photos never load by themselves.'}>
      <Toggle id="less-data" icon="bolt" tone={80} on={less} note="Nothing in chats loads until you tap it" onClick={() => { lessData.set(!less); set({ lessData: !less }); }}>Use less data</Toggle>
      {AUTO_KINDS.map((kind) => <Toggle key={kind} id={`auto-${kind}`} icon={KINDS[kind][0]} tone={KINDS[kind][1]} on={auto[kind]} disabled={less} onClick={() => setAuto(kind, !auto[kind])}>{KINDS[kind][2]}</Toggle>)}
    </Group>
  );
}
