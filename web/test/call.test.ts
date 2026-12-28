import { describe, expect, it } from 'vitest';
import { previewOf, spokenFor } from '../src/lib/format';
import { checked } from '../src/state/read';
import { lastIn } from '../src/state/select';
import type { Chat, Content } from '../src/types';

const call = (how: string, seconds: unknown = 0) => checked({ kind: 'call', text: 'kuch aur', call: { how, seconds } });
describe('call ka nishan chat mein', () => {
  it('waqt: minute, aur ghante se upar ghante bhi', () => {
    expect([0, 65, 3599, 3600, 3725].map(spokenFor)).toEqual(['0:00', '1:05', '59:59', '1:00:00', '1:02:05']);
  });
  it('dost ki app se ghalat cheez aaye to nahi mante', () => {
    expect(call('ended', 65)).toEqual({ kind: 'call', text: '', call: { how: 'ended', seconds: 65 } });
    expect(call('ended', 1e12)?.call?.seconds).toBe(86_400);
    expect(call('ended', -5)?.call?.seconds).toBe(0);
    expect(call('ended', 'x')?.call?.seconds).toBe(0);
    expect(call('missed', 90)?.call?.seconds).toBe(0); // uthai hi nahi to waqt kaisa
    expect(call('hacked')).toBeNull();
    expect(checked({ kind: 'call', text: '' })).toBeNull();
  });
  it('list mein kya likha aata hai', () => {
    expect(previewOf(call('ended', 65))).toBe('Voice call, 1:05');
    expect(previewOf(call('declined'))).toBe('Voice call, declined');
    const s = { me: { username: 'omar' }, people: new Map() } as unknown as Parameters<typeof lastIn>[0];
    const chat = { id: 'maryam:omar', kind: 'direct' } as unknown as Chat;
    const content = call('missed') as Content;
    expect(lastIn(s, chat, { from: 'omar', content })).toBe('Voice call, no answer');
    expect(lastIn(s, chat, { from: 'maryam', content })).toBe('Missed voice call');
  });
});
