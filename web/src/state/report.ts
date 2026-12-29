// "Report a problem": safha kahin se bhi khulta hai (Settings, lagi nahi call, tooti hui app), aur adhoori likhai saath rehti hai.
import { noteLast } from '../lib/trouble';
import type { BugPlace } from '../types';
import { goSettings, openSettings } from './settings';
import { get, myself } from './store';

export interface BugDraft { place: BugPlace | null; text: string; shot: File | null; device: boolean }
const blank = (): BugDraft => ({ place: null, text: '', shot: null, device: true });
let kept = { who: '', draft: blank() };
/** Likhte likhte kisi chat par gaye aur wapas aaye: sab wahin. Doosre account ko nahi milti. */
export function bugDraft() {
  const who = myself().username;
  if (kept.who !== who) kept = { who, draft: blank() };
  return kept.draft;
}
export const keepBugDraft = (draft: BugDraft) => { kept = { who: myself().username, draft }; };
export const dropBugDraft = () => keepBugDraft(blank());

/** mine: jawab dekhne aaye hain, naya likhne nahi. */
export const arriving = { mine: false };
export function openReport({ place, mine = false }: { place?: BugPlace; mine?: boolean } = {}) {
  if (place) keepBugDraft({ ...bugDraft(), place });
  arriving.mine = mine;
  if (get().settings) goSettings('report'); else openSettings('report');
}

// App toot jaye to form usi waqt nahi khul sakta: ghalti likh kar dobara khulte hain, phir form.
const CRASH = 'enclave.crash';
export function reportCrash(line: string) {
  sessionStorage.setItem(CRASH, line);
  location.reload();
}
export function afterCrash() {
  const line = sessionStorage.getItem(CRASH);
  if (line === null) return;
  sessionStorage.removeItem(CRASH);
  noteLast(line);
  openReport({ place: 'other' });
}
