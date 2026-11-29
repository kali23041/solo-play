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

test('a working proxy wins without waiting for a hanging one', async () => {
  net.init(fs.mkdtempSync(path.join(os.tmpdir(), 'sp-')));
  const good = http.createServer((q, r) => r.end(JSON.stringify({ status: 'success', query: '9.9.9.9', countryCode: 'JP', city: 'Tokyo', lat: 35, lon: 139, timezone: 'Asia/Tokyo' })));
  let lookups = 0; good.on('request', () => lookups++);
  good.on('connect', (q, s) => s.end('HTTP/1.1 200 OK\r\n\r\n')).listen(0);
  const hang = http.createServer(() => {}).on('connect', () => {}).listen(0);
  net.add(`127.0.0.1:${hang.address().port}\n127.0.0.1:${good.address().port}`);
  const t = Date.now(), p = await net.pick('JP');
  assert.equal(p.info.ip, '9.9.9.9'); assert.ok(Date.now() - t < 3000);
  await net.check(p.id, true); assert.equal(lookups, 1);
  for (const s of [good, hang]) { s.closeAllConnections(); s.close(); }
});

test('email is only typed into a Google email box', () => {
  const { emailField } = require('../lib/avd');
  const box = (o = {}) => { const a = { text: '', class: 'android.widget.EditText', package: 'com.google.android.gms', password: 'false', bounds: '[40,300][680,400]', ...o }; return '<node ' + Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ') + ' />'; };
  assert.deepEqual(emailField(box()), { x: 360, y: 350 });
  assert.deepEqual(emailField(box({ text: 'Email or phone' })), { x: 360, y: 350 });
  for (const no of [box({ password: 'true' }), box({ package: 'com.other' }), box({ text: 'a@b.c' }), box() + box(), '']) assert.equal(emailField(no), null);
});
