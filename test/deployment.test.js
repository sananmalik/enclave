// Deployment-script regression checks: relay credentials must survive container recreation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const script = readFileSync(new URL('../update.sh', import.meta.url), 'utf8');

const relaySettings = [
  'TURN_KEY_ID',
  'TURN_KEY_TOKEN',
  'TURN_GB',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_USAGE_TOKEN',
];

test('deployment script preserves every Cloudflare relay setting from the old container', () => {
  for (const name of relaySettings) {
    assert.match(
      script,
      new RegExp(name + '=\\$\\(setting ' + name + '\\b'),
      name + ' must be recovered from the existing container or supplied environment',
    );
  }
});

test('deployment script passes every Cloudflare relay setting to the new container', () => {
  const dockerRun = script.slice(script.indexOf('docker run -d'), script.indexOf('\nfor _ in'));
  for (const name of relaySettings) {
    assert.match(dockerRun, new RegExp('-e ' + name + '(?:=|\\s|\\\\)'), name + ' must reach the replacement container');
  }
});

test('relay secrets are passed to Docker by environment-variable name', () => {
  const dockerRun = script.slice(script.indexOf('docker run -d'), script.indexOf('\nfor _ in'));
  assert.match(dockerRun, /-e TURN_KEY_TOKEN(?:\s|\\)/);
  assert.match(dockerRun, /-e CLOUDFLARE_USAGE_TOKEN(?:\s|\\)/);
  assert.doesNotMatch(dockerRun, /-e TURN_KEY_TOKEN=\$TURN_KEY_TOKEN/);
  assert.doesNotMatch(dockerRun, /-e CLOUDFLARE_USAGE_TOKEN=\$CLOUDFLARE_USAGE_TOKEN/);
});

test('deployment script has valid Bash syntax', () => {
  const result = spawnSync('bash', ['-n', new URL('../update.sh', import.meta.url).pathname], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});
