const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')), abi = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64', image = `android-28/google_apis_playstore/${abi}`;
process.env.ANDROID_AVD_HOME = path.join(tmp, 'avd'); process.env.ANDROID_HOME = path.join(tmp, 'sdk');
fs.mkdirSync(path.join(tmp, 'sdk/system-images', image), { recursive: true }); fs.writeFileSync(path.join(tmp, 'sdk/system-images', image, 'system.img'), '');
const avd = require('../lib/avd'); require('../lib/net').init(tmp);
const base = { image, ram: 1536, cores: 2, width: 720, height: 1280, dpi: 320, disk: 6, lite: 'ultra', ipMode: 'direct', locMode: 'random' };
test('the randomized place shown is the one saved', async () => {
  const s = await avd.suggest('JP');
  assert.equal(s.cc, 'JP'); assert.equal(s.ip, ''); assert.match(s.problem, /Add proxies/);
  avd.create({ ...base, title: 'One', count: 1, suggestion: s.id });
  assert.equal(avd.list()[0].place.city, s.city);
  const n = await avd.suggest('BR');
  await avd.edit({ ...avd.list()[0], suggestion: n.id });
  assert.equal(avd.list()[0].place.cc, 'BR');
});
test('several devices do not share one place', () => {
  avd.create({ ...base, title: 'Many', count: 3, suggestion: 'x' });
  const many = avd.list().filter(d => d.title.startsWith('Many'));
  assert.equal(many.length, 3); assert.ok(many.every(d => !d.place));
});
