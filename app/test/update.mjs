// Update notice of the native apps (js/update.js): versions, the feed, and a full check with a fake app and a fake feed.
import assert from 'node:assert/strict';
import { versionNumbers, isNewer, releaseFor, nativeApp, startUpdateChecks } from '../js/update.js';

assert.deepEqual(versionNumbers('0.1'), [0, 1, 0]); assert.deepEqual(versionNumbers('v1.2.3'), [1, 2, 3]); assert.equal(versionNumbers('x'), null);
assert.ok(isNewer('0.2.0', '0.1')); assert.ok(!isNewer('0.1.0', '0.1')); assert.ok(isNewer('0.10.0', '0.9.9')); assert.ok(!isNewer('bad', '0.1'));
const feed = { repo: 'geppo1988/hompero-studio', version: '0.2.0', files: { windows: { name: 'HomperoStudio-Setup-0.2.0.exe', size: '122 MB', bytes: 5, sha256: 'A'.repeat(64) }, android: { name: 'a/b.apk' } } };
const w = releaseFor(feed, 'windows');
assert.equal(w.url, 'https://github.com/geppo1988/hompero-studio/releases/download/v0.2.0/HomperoStudio-Setup-0.2.0.exe');
assert.equal(w.sha256, 'a'.repeat(64)); assert.equal(w.bytes, 5);
assert.equal(releaseFor(feed, 'android'), null, 'a name with a slash is refused');
assert.equal(releaseFor({ ...feed, repo: 'x' }, 'windows'), null);
assert.equal(nativeApp({}), null);
assert.equal(nativeApp({ HomperoAndroid: { version: () => '0.1' } }).kind, 'android');

// a whole check: Windows app 0.1.0, feed 0.2.0 -> notice; "Later" -> no notice for 0.2.0 again
const shown = [];
globalThis.hompero = { platform: 'windows', version: async () => '0.1.0', installUpdate: async () => 'ok' };
globalThis.fetch = async () => ({ ok: true, json: async () => feed });
const stop = startUpdateChecks((r, a) => shown.push([r?.version, a]), { first: 0, every: 30 });
await new Promise((r) => setTimeout(r, 20));
assert.equal(shown[0][0], '0.2.0'); assert.equal(shown[0][1].kind, 'windows'); assert.equal(await shown[0][1].install(), 'ok');
shown[0][1].later(); assert.equal(shown[1][0], undefined);
await new Promise((r) => setTimeout(r, 50)); assert.equal(shown.length, 2, 'no notice again after Later');
stop(); delete globalThis.hompero;
console.log('update ok');
