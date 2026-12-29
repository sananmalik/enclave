// "Report a problem": app aur portal dono ke mushtarka lafz.
import type { BugFacts, BugPlace } from '../types';

export const BUG_PLACES: Record<BugPlace, string> = { chats: 'Chats', calls: 'Calls', stories: 'Stories', wall: 'Wall', notifications: 'Notifications', login: 'Login', other: 'Something else' };
export const FACT_NAMES: Record<keyof BugFacts, string> = { version: 'Enclave version', app: 'Browser and device', screen: 'Window size', error: 'Last error' };
export const factList = (facts: BugFacts | null) => (Object.keys(FACT_NAMES) as (keyof BugFacts)[]).flatMap((k) => (facts?.[k] ? [[FACT_NAMES[k], facts[k]] as const] : []));
