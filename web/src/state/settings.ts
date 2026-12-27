// Settings kholna, aur chhorne se pehle poochhna. Likha hua naam ya about khamoshi se zaya na ho.
import { create } from 'zustand';
import { deviceName } from '../lib/format';
import { mineDevices } from '../lib/local';
import { api, errorText } from '../lib/net';
import type { Device } from '../types';
import { ask, get, myself, set, type SettingsPage } from './store';

let unsaved = false;
export const keepUnsaved = (yes: boolean) => { unsaved = yes; };
export async function leaveSettings(then: () => void) {
  if (unsaved && get().settings && !await ask('Your changes are not saved yet. Leave without saving?', 'Leave')) return;
  unsaved = false;
  then();
}
export const openSettings = (page: SettingsPage = 'home') => set({ settings: page, info: null, finding: false });
export const closeSettings = () => void leaveSettings(() => set({ settings: null }));
export const goSettings = (page: SettingsPage) => { if (get().settings !== page) void leaveSettings(() => set({ settings: page })); };

/** Jin devices par mera account khula hai. list null: abhi aa rahi hai. */
export const useDevices = create(() => ({ list: null as readonly Device[] | null, error: '', mine: {} as Readonly<Record<string, true>> }));
export async function loadDevices() {
  const who = myself().username;
  useDevices.setState({ error: '', mine: mineDevices.all(who) });
  try {
    const { devices } = await api<{ devices: Device[] }>('devices');
    if (get().me?.username === who) useDevices.setState({ list: devices });
  } catch (e) { useDevices.setState({ error: errorText(e) }); }
}
/** Sab dekh liye, sab mere hain. Jo ab maujood nahi un ka nishan bhi hatta hai. */
export function allMine() {
  const who = myself().username;
  const here = new Set((useDevices.getState().list ?? []).map((d) => d.id));
  for (const id of Object.keys(mineDevices.all(who))) if (!here.has(id)) mineDevices.set(who, id, undefined);
  let mine: Record<string, true> = {};
  for (const id of here) mine = mineDevices.set(who, id, true);
  useDevices.setState({ mine });
}
export async function endDevice(d: Device) {
  if (!await ask(`Log out ${deviceName(d.device)}? It will need the password to come back.`, 'Log out')) return false;
  await api('device-end', { id: d.id });
  await loadDevices();
  return true;
}
