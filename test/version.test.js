// public/ banaya hua code hai: version badal kar build na chalayein to About purana number dikhata hai.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('the built app shows the version in package.json', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.ok(read('public/app.js').includes(`Version ${version}`), `public/app.js is not built for ${version}: run "npm run build" in web/`);
});
