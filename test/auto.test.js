const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const auto = require('../lib/auto');
auto.init(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')));
const PKG = 'com.me.app', LINK = 'https://play.google.com/store/apps/details?id=' + PKG + '&hl=en';
function fake(list, o = {}) {
  const ev = [], ds = list.map(d => ({ title: d.name, accounts: ['a@b.c'], installed: true, status: 'stopped', front: 'launcher.x', ...d }));
  const by = n => ds.find(d => d.name === n);
  let on = 0, most = 0;
  return { ev, ds, most: () => most, dev: {
    state: async () => ds.map(d => ({ ...d })),
    start: async n => { if (by(n).startError) throw new Error(by(n).startError); ev.push('start ' + n); by(n).status = 'running'; most = Math.max(most, ++on); },
    stop: async n => { ev.push('stop ' + n); by(n).status = 'stopped'; on--; },
    screen: async () => Buffer.from('png'), install: async () => {},
    shell: async (n, c) => {
      const d = by(n); ev.push(`${n}: ${c}`);
      if (c.startsWith('pm list')) return d.installed ? `package:${PKG}.other\npackage:${PKG}\n` : `package:${PKG}.other\n`;
      if (c.startsWith('monkey')) { d.front = d.crash ? 'launcher.x' : PKG; return ''; }
      if (c.startsWith('dumpsys activity')) return `  mResumedActivity: ActivityRecord{1 u0 ${d.front}/.Main t1}\n`;
      if (c.startsWith('uiautomator')) return '<node text="Log in &amp; go" bounds="[0,0][100,50]" />';
      return o.shell?.(c) ?? '';
    } } };
}
const go = async (f, a, names) => {
  const r = auto.createRunner(f.dev, { tick: 2, settle: 0 });
  await r.start({ ...auto.DEFAULT, link: LINK, gap: 0, steps: auto.DEFAULT.steps.map(s => s.type === 'wait' ? { type: 'wait', sec: 1 } : s), ...a }, names || f.ds.map(d => d.name));
  return r;
};
const res = r => r.get().items.map(i => i.status);

test('finds the app id in links', () => {
  assert.equal(auto.pkgFromLink(LINK), PKG);
  assert.equal(auto.pkgFromLink('https://play.google.com/apps/testing/' + PKG), PKG);
  assert.equal(auto.pkgFromLink('market://details?id=' + PKG), PKG);
  assert.throws(() => auto.pkgFromLink('file:///etc'));
});
test('default run: one at a time, closes each, skips signed-out and not installed', async () => {
  const f = fake([{ name: 'A' }, { name: 'B', accounts: [] }, { name: 'C', installed: false }, { name: 'D', crash: true }, { name: 'E' }]);
  const r = await go(f); await r.wait();
  assert.deepEqual(res(r), ['passed', 'skipped', 'skipped', 'failed', 'passed']);
  assert.equal(f.most(), 1);
  assert.ok(!f.ev.includes('start B'));
  assert.ok(f.ds.every(d => d.status === 'stopped'));
  assert.ok(f.ev.some(e => e.includes(`-d '${LINK}' -p com.android.vending`)));
  assert.equal(fs.readdirSync(r.get().dir).length, 2);
  assert.equal(auto.history()[0].items.length, 5);
});
test('a profile that cannot start does not stop the rest', async () => {
  const f = fake([{ name: 'A', startError: 'No working proxy' }, { name: 'B' }]), r = await go(f); await r.wait();
  assert.deepEqual(res(r), ['failed', 'passed']);
});
test('stop closes the open emulator; added profiles join the queue', async () => {
  const f = fake([{ name: 'A' }, { name: 'B' }]), r = await go(f, { sec: 60, steps: [{ type: 'wait' }] }, ['A']);
  await r.add(['B']); await new Promise(x => setTimeout(x, 60));
  r.skip(); await new Promise(x => setTimeout(x, 80));
  r.cancel(); await r.wait();
  assert.deepEqual(res(r), ['skipped', 'stopped']);
  assert.ok(f.ds.every(d => d.status === 'stopped'));
});
test('pause step waits for continue', async () => {
  const f = fake([{ name: 'A' }]), r = await go(f, { steps: [{ type: 'askMe', text: 'Install it' }] });
  await new Promise(x => setTimeout(x, 60));
  assert.equal(r.get().ask, 'Install it'); assert.equal(res(r)[0], 'running');
  r.pause(false); await r.wait(); assert.equal(res(r)[0], 'passed');
});
test('touch steps only act on the tested app', async () => {
  const f = fake([{ name: 'A' }]);
  let r = await go(f, { steps: [{ type: 'tapText', text: 'log in' }] }); await r.wait();
  assert.equal(res(r)[0], 'failed'); assert.ok(!f.ev.some(e => e.includes('input tap')));
  r = await go(f, { steps: [{ type: 'openApp' }, { type: 'tapText', text: 'log in & go' }] }); await r.wait();
  assert.equal(res(r)[0], 'passed'); assert.ok(f.ev.some(e => e.endsWith('input tap 50 25')));
});
test('if, otherwise, repeat and retries', async () => {
  const f = fake([{ name: 'A', installed: false }]);
  let r = await go(f, { steps: [{ type: 'if', cond: 'installed' }, { type: 'fail' }, { type: 'else' }, { type: 'repeat', times: 3 }, { type: 'closeApp' }, { type: 'end' }, { type: 'end' }] }); await r.wait();
  assert.equal(res(r)[0], 'passed'); assert.equal(f.ev.filter(e => e.includes('force-stop')).length, 3);
  for (const bad of [['if'], ['end'], ['else'], ['repeat', 'else']]) assert.throws(() => auto.parse(bad.map(type => ({ type, cond: 'installed' }))));
});
test('shell text stays quoted', async () => {
  const f = fake([{ name: 'A' }]), r = await go(f, { steps: [{ type: 'openLink', url: "https://x.y/?a='$(reboot)" }] }); await r.wait();
  const c = f.ev.find(e => e.includes('am start'));
  assert.match(c, /-d 'https:\/\/x\.y\/\?a=(%27|'\\'')\$\(reboot\)'$/);
});
