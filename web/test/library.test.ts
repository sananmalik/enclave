import { expect, test } from 'vitest';
import { inSpans, linksOf, putInOrder, shelfOf, spanOf } from '../src/lib/library';
import type { Content, Item } from '../src/types';

const item = (id: number, content: Partial<Content> | null, more: Partial<Item> = {}): Item => ({ id, chat: 'a:b', cid: `c${id}`, from: 'a', ts: id, reactions: [], votes: [], content: content && { kind: 'text', text: '', ...content }, ...more }) as Item;
const file = (thumb = '') => ({ id: 'f', key: 'k', name: 'x', type: '', size: 5, thumb }) as Content['file'];

test('har cheez apne khane mein', () => {
  expect(shelfOf(item(1, { kind: 'image', file: file() }))).toBe('media');
  expect(shelfOf(item(1, { kind: 'video', file: file('t') }))).toBe('media');
  expect(shelfOf(item(1, { kind: 'video', file: file() }))).toBe('files'); // tasveer nahi: khane mein dikhane ko kuch nahi
  expect(shelfOf(item(1, { kind: 'voice', file: file() }))).toBe('voice');
  expect(shelfOf(item(1, { kind: 'file', file: file() }))).toBe('files');
  for (const none of [item(1, { kind: 'image', file: file(), once: true }), item(1, { deleted: true }), item(1, null), item(1, { text: 'salam' }), { ...item(1, { kind: 'image', file: file() }), id: undefined } as unknown as Item]) expect(shelfOf(none)).toBeNull();
});
test('tarteeb: nayi pehle, ya bari pehle; barabar ho to nayi', () => {
  const list = [[1, 50], [2, 9], [3, 50]].map(([id, size]) => ({ item: item(id!, {}), size: size! }));
  expect(putInOrder(list, 'new').map((f) => f.item.id)).toEqual([3, 2, 1]);
  expect(putInOrder(list, 'size').map((f) => f.item.id)).toEqual([3, 1, 2]);
});
test('links: har aik aik dafa, chhupa hua kabhi nahi, aur apne message ka link nahi', () => {
  const of = (text: string, more: Partial<Content> = {}) => linksOf(item(1, { text, ...more }), 'https://ghar.test');
  expect(of('dekho https://a.com/x aur http://b.org https://a.com/x')).toEqual(['https://a.com/x', 'http://b.org']);
  expect(of('||raaz https://chhupa.com|| https://khula.com')).toEqual(['https://khula.com']);
  expect(of('||do\nqataarein https://chhupa.com||')).toEqual([]);
  expect(of('https://ghar.test/#open=a%3Ab&message=0123456789abcdef')).toEqual([]);
  expect(of('javascript:alert(1) www.a.com')).toEqual([]);
  expect(of('https://a.com', { kind: 'image', file: file() })).toEqual(['https://a.com']); // photo ke sath likha hua bhi
  expect(of('https://a.com', { deleted: true })).toEqual([]);
  expect(linksOf(item(1, null), '')).toEqual([]);
});
test('unwan: aaj, kal, yeh hafta, mahina, aur doosre saal ka mahina saal ke sath', () => {
  const now = new Date(2026, 11, 26, 9).getTime();
  const at = (y: number, m: number, d: number) => new Date(y, m, d, 23, 50).getTime();
  expect([at(2026, 11, 26), at(2026, 11, 25), at(2026, 11, 20), at(2026, 11, 19), at(2026, 2, 1), at(2025, 11, 30)].map((t) => spanOf(t, now)))
    .toEqual(['Today', 'Yesterday', 'Last 7 days', 'December', 'March', 'December 2025']);
  expect(inSpans([at(2026, 11, 26), at(2026, 11, 26), at(2026, 2, 1)], (t) => t, now).map((s) => [s.name, s.list.length])).toEqual([['Today', 2], ['March', 1]]);
});
