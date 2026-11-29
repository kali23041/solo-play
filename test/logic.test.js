const test = require('node:test'), assert = require('node:assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const net = require('../lib/net'), geo = require('../lib/geo'), { inputLines } = require('../lib/avd'), { thumb, thumbChoices } = require('../ui/thumbs');

test('reads every proxy format', () => {
  assert.equal(net.parse('1.2.3.4:8080').url, 'http://1.2.3.4:8080');
  assert.equal(net.parse('1.2.3.4:80').url, 'http://1.2.3.4:80');
  assert.equal(net.parse('h.com:99:me:p@ss/w').url, 'http://me:p%40ss%2Fw@h.com:99');
  assert.equal(net.parse('http://u:p@h.com:99').url, 'http://u:p@h.com:99');
  for (const bad of ['socks5://h:1', 'justhost', 'h.com:99999']) assert.throws(() => net.parse(bad));
  assert.throws(() => net.parse('socks5://u:secret@h:1'), e => !/secret/.test(e.message));
});
test('places are valid', () => {
  const zones = new Set();
  for (const { cc } of geo.countries()) for (let i = 0; i < 12; i++) {
    const p = geo.randomPlace(cc);
    assert.equal(p.cc, cc); assert.ok(Math.abs(p.lat) < 90 && Math.abs(p.lon) <= 180); zones.add(p.tz);
  }
  for (const tz of zones) new Intl.DateTimeFormat('en', { timeZone: tz });
});
test('typed text cannot run commands', () => {
  assert.deepEqual(inputLines({ type: 'text', text: "a'; rm -rf /" }), ["input text 'a'\\'';%srm%s-rf%s/'"]);
  assert.deepEqual(inputLines({ type: 'text', text: '5%s' }), ["input text '5%'", "input text 's'"]);
  assert.throws(() => inputLines({ type: 'text', text: 'a\nb' }));
  assert.throws(() => inputLines({ type: 'tap', x: '1;ls', y: 2 }));
  assert.throws(() => inputLines({ type: 'key', key: 'constructor' }));
});
test('thumbnails draw and repeat exactly', () => {
  for (let i = 1; i < 300; i++) assert.doesNotMatch(thumb(i), /NaN|undefined/);
  const strip = s => s.replace(/g\d+/g, '');
  assert.equal(strip(thumb(77)), strip(thumb(77)));
  assert.ok(thumbChoices(12).every(n => n > 0 && n < 1e6));
});
test('a dead proxy is refused, never skipped', async () => {
  net.init(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')));
  await assert.rejects(net.pick(''), /Add a proxy/);
  const s = http.createServer((q, r) => { r.writeHead(502); r.end(); }).listen(0);
  net.add(`127.0.0.1:${s.address().port}`);
  await assert.rejects(net.pick(''), /No working proxy/);
  assert.equal(net.list()[0].ok, false); assert.ok(!('url' in net.list()[0]));
  s.closeAllConnections(); s.close();
});
