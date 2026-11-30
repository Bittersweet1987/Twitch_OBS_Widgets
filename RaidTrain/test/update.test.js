import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { Updater, compareVersions, parseVersion } from '../server/update.js';
import { quietLog } from './helpers.js';

const app = { name: 'Raid Train', version: '1.0.3', repo: 'x/y', tagPrefix: 'raidtrain-v', assetPrefix: 'RaidTrain-' };
const rel = (tag, extra = {}) => ({ tag_name: tag, draft: false, prerelease: false, body: '', html_url: 'https://github.com/x/y', assets: [{ name: `RaidTrain-${tag.split('v').pop()}.zip`, size: 10, browser_download_url: `https://github.com/x/y/releases/download/${tag}/a.zip` }], ...extra });
const fakeFetch = (list) => async () => ({ ok: true, status: 200, json: async () => list });

test('Versionsvergleich im Format x.y.z', () => {
  assert.deepEqual(parseVersion('1.2.3'), [1, 2, 3]);
  assert.equal(parseVersion('1.2'), null);
  assert.ok(compareVersions('1.0.10', '1.0.9') > 0);
  assert.ok(compareVersions('2.0.0', '1.9.99') > 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
});

test('Neueste passende Version wird gefunden, fremde Tags/Entwürfe ignoriert', async () => {
  const u = new Updater({ appInfo: app, rootDir: '.', dataDir: os.tmpdir(), log: quietLog, underLauncher: true, feedUrl: null,
    fetch: fakeFetch([rel('raidtrain-v1.0.4'), rel('raidtrain-v1.0.10'), rel('cardpack-v9.0.0'), rel('raidtrain-v1.0.11', { draft: true }), rel('raidtrain-v1.0.12', { prerelease: true })]) });
  const s = await u.check();
  assert.equal(s.status, 'available');
  assert.equal(s.latest, '1.0.10');
});

test('Keine neuere Version → aktuell', async () => {
  const u = new Updater({ appInfo: app, rootDir: '.', dataDir: os.tmpdir(), log: quietLog, underLauncher: true, feedUrl: null, fetch: fakeFetch([rel('raidtrain-v1.0.3'), rel('raidtrain-v1.0.1')]) });
  assert.equal((await u.check()).status, 'current');
});

test('Installation nur in der App und nur von GitHub-Adressen', async () => {
  const notApp = new Updater({ appInfo: app, rootDir: '.', dataDir: os.tmpdir(), log: quietLog, underLauncher: false, feedUrl: null, fetch: fakeFetch([rel('raidtrain-v1.0.4')]) });
  await notApp.check();
  await assert.rejects(() => notApp.install(), /nur in der Raid Train-App/);
  const bad = rel('raidtrain-v1.0.4');
  bad.assets[0].browser_download_url = 'https://evil.example.com/a.zip';
  const u = new Updater({ appInfo: app, rootDir: '.', dataDir: os.tmpdir(), log: quietLog, underLauncher: true, feedUrl: null, fetch: fakeFetch([bad]) });
  await u.check();
  await assert.rejects(() => u.install(), /Unerwartete Download-Adresse/);
});
