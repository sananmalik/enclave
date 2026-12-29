import { expect, test } from 'vitest';
import { backAt, closesAt, drag, flung, glideFor, isDoubleTap, isTap, nextTab, pace, rowAction, wayOf } from '../src/lib/gesture';
test('ishare ki taraf: 10 px se pehle faisla nahi, seedha jidhar zyada gaya wohi', () => {
  expect(wayOf(4, 5)).toBeUndefined();
  expect(wayOf(30, 5)).toBe('right');
  expect(wayOf(-30, 8)).toBe('left');
  expect(wayOf(3, 40)).toBe('down');
});
test('tircha ya upar ki taraf: koi ishara nahi, list scroll hoti hai', () => {
  expect(wayOf(20, 20)).toBeNull();
  expect(wayOf(2, -40)).toBeNull();
});
test('kheenchna ungli se peeche chalta hai aur hadd se aage nahi', () => {
  expect(drag(100, 200)).toBeCloseTo(55);
  expect(drag(-50, 200)).toBe(0);
  expect(drag(1000, 90)).toBe(90);
});
test('tab: Chats, Stories, Calls, Wall ki tarteeb mein aage peeche, kinaron ke aage kuch nahi', () => {
  expect(nextTab('chats', 'left')).toBe('stories');
  expect(nextTab('stories', 'left')).toBe('calls');
  expect(nextTab('calls', 'left')).toBe('wall');
  expect(nextTab('wall', 'right')).toBe('calls');
  expect(nextTab('calls', 'right')).toBe('stories');
  expect(nextTab('stories', 'right')).toBe('chats');
  expect(nextTab('chats', 'right')).toBeNull();
  expect(nextTab('wall', 'left')).toBeNull();
});
test('qatar: daayein parha ya na parha, baayein archive', () => {
  expect(rowAction('right')).toBe('unread');
  expect(rowAction('left')).toBe('archive');
});
test('wapas jane ki hadd: chhoti screen par teesra hissa, bari par 120 px', () => {
  expect(backAt(300)).toBe(90);
  expect(backAt(1000)).toBe(120);
});
test('dabana: jaldi utha aur ungli na hili to tap, warna nahi', () => {
  expect(isTap(120, 4)).toBe(true);
  expect(isTap(400, 4)).toBe(false);
  expect(isTap(120, 20)).toBe(false);
});
test('do dafa dabana: 320 ms ke andar aur usi jagah, warna do alag tap', () => {
  expect(isDoubleTap(200, 10)).toBe(true);
  expect(isDoubleTap(500, 10)).toBe(false);
  expect(isDoubleTap(200, 60)).toBe(false);
});
test('neeche wala dabba: unchai ka 30% kheencho to band, zyada se zyada 140 px', () => {
  expect(closesAt(300)).toBe(90);
  expect(closesAt(800)).toBe(140);
});
test('jhatka: tez aur thora sa bhi kaafi, dheema ya ruk kar utha to nahi', () => {
  const p = pace();
  p.begin(0);
  for (const [at, x] of [[16, 12], [32, 26], [48, 42]] as const) p.add(at, x);
  expect(flung(p.speed(52), 42)).toBe(true);
  expect(p.speed(160)).toBe(0); // ungli ruk gayi thi
  p.begin(1000);
  for (let i = 1; i <= 30; i++) p.add(1000 + i * 16, i * 2);
  expect(flung(p.speed(1484), 60)).toBe(false);
  expect(flung(3, 8)).toBe(false); // kaanpti ungli
});
test('jhatka: pichla ishara agle mein nahi ginta, aur ulti taraf ki raftar manfi hai', () => {
  const p = pace();
  p.begin(0);
  p.add(16, 90);
  p.begin(30);
  p.add(46, 90);
  p.add(62, 60);
  expect(p.speed(64)).toBeCloseTo(60 / 32);
  p.begin(100);
  p.add(120, -30);
  expect(p.speed(122)).toBeLessThan(0);
});
test('baqi rasta: tez ungli par jaldi, magar 120 se 260 ms ke darmiyan', () => {
  expect(glideFor(300, 0)).toBe(214);
  expect(glideFor(390, 9)).toBe(120);
  expect(glideFor(900, 0.2)).toBe(260);
});
