// Settings: naye login ki pehchan, aur talash ka har rasta asal qatar tak.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { PLACES } from '../src/lib/places';
import { strangers } from '../src/lib/watch';
import type { Device } from '../src/types';

const device = (id: string, current = false): Device => ({ id, current, created: 1, device: null });
test('sirf woh login ajnabi hai jo na yeh device ho aur na maana hua', () => {
  const list = [device('here', true), device('old'), device('new')];
  expect(strangers(list, { old: true }).map((d) => d.id)).toEqual(['new']);
  expect(strangers(list, { old: true, new: true })).toEqual([]);
  expect(strangers(null, {})).toEqual([]);
});
test('talash: har naam aik hi dafa, aur har rasta kisi maujood cheez par', () => {
  const source = ['dialogs', 'ui'].flatMap((d) => readdirSync(`${import.meta.dirname}/../src/${d}`).map((f) => readFileSync(`${import.meta.dirname}/../src/${d}/${f}`, 'utf8'))).join('\n');
  expect(new Set(PLACES.map((p) => p.name)).size).toBe(PLACES.length);
  expect(PLACES.filter((p) => !source.includes(`id="${p.id}"`))).toEqual([]);
});
