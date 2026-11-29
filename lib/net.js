// The user's own proxy list. Each profile can leave through one of them.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
let file;
const init = dir => { file = path.join(dir, 'proxies.json'); };
const load = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; } };
function save(list) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(list), { mode: 0o600 }); // may hold passwords
}

// Accepts host:port, host:port:user:pass, user:pass@host:port, with or without http://
function parse(line) {
  let s = line.trim().replace(/^http:\/\//i, '');
  if (/^[a-z0-9]+:\/\//i.test(s)) throw new Error(`Only HTTP proxies work: ${hide(line)}`);
  const four = /^([^:@\s]+):(\d+):([^:\s]+):(\S+)$/.exec(s);
  if (four) s = `${encodeURIComponent(four[3])}:${encodeURIComponent(four[4])}@${four[1]}:${four[2]}`;
  let u;
  try { u = new URL('http://' + s); } catch { throw new Error(`Not a proxy: ${hide(line)}`); }
  const port = u.port || (/:80$/.test(u.host + s) ? '80' : '');
  if (!u.hostname || !port) throw new Error(`Add a port: ${hide(line)}`);
  const auth = u.username ? `${u.username}:${u.password}@` : '', url = `http://${auth}${u.hostname}:${port}`;
  return { id: crypto.createHash('sha1').update(url).digest('hex').slice(0, 10), url, label: `${u.hostname}:${port}` };
}
const hide = s => s.trim().replace(/\/\/.*@/, '//').replace(/^.*@/, '').split(':').slice(0, 2).join(':').slice(0, 60);

function add(text) {
  const list = load(), seen = new Set(list.map(p => p.id));
  for (const l of String(text).split(/\r?\n/)) {
    if (!l.trim()) continue;
    const p = parse(l);
    if (!seen.has(p.id)) { seen.add(p.id); list.push(p); }
  }
  save(list);
}
const remove = id => save(load().filter(p => p.id !== id));
// Never hand passwords to the window.
const list = () => load().map(({ url, ...p }) => p);

function proxyOptions(url) {
  const u = new URL(url), headers = {};
  if (u.username) headers['Proxy-Authorization'] = 'Basic ' + Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString('base64');
  return { host: u.hostname, port: u.port || 80, headers, timeout: 7000 };
}
const INFO = 'http://ip-api.com/json/?fields=status,query,countryCode,city,lat,lon,timezone';
function getInfo(url) {
  return new Promise((ok, no) => {
    const o = url ? proxyOptions(url) : { host: 'ip-api.com', port: 80, headers: {}, timeout: 7000 };
    const r = http.get({ ...o, path: url ? INFO : INFO.replace('http://ip-api.com', ''), headers: { ...o.headers, Host: 'ip-api.com' } }, res => {
      let b = '';
      res.on('data', d => { if ((b += d).length > 5000) r.destroy(new Error('Unexpected answer')); });
      res.on('end', () => { try { ok(parseInfo(b)); } catch { no(new Error(res.statusCode === 407 ? 'Wrong proxy username or password' : `No usable answer (${res.statusCode})`)); } });
      res.on('error', no);
    });
    r.on('timeout', () => r.destroy(new Error('Timed out')));
    r.on('error', no);
  });
}
function parseInfo(body) {
  const j = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
  if (j.status !== 'success' || !isFinite(j.lat) || !isFinite(j.lon)) throw new Error('No location');
  const clean = (s, re) => String(s || '').replace(re, '').slice(0, 60);
  return { ip: clean(j.query, /[^0-9a-f.:]/gi), cc: clean(j.countryCode, /[^A-Z]/g), city: clean(j.city, /[\x00-\x1f<>]/g), lat: +j.lat, lon: +j.lon, tz: clean(j.timezone, /[^A-Za-z0-9_+\-/]/g) };
}
// Apps use HTTPS, so the proxy must also allow tunnels.
function tunnel(url) {
  return new Promise((ok, no) => {
    const o = proxyOptions(url), r = http.request({ ...o, method: 'CONNECT', path: 'www.google.com:443', headers: { ...o.headers, Host: 'www.google.com:443' } });
    r.on('connect', (res, s) => { s.destroy(); res.statusCode === 200 ? ok() : no(new Error('Proxy refuses secure connections')); });
    r.on('response', res => { res.resume(); no(new Error('Proxy refuses secure connections')); });
    r.on('timeout', () => r.destroy(new Error('Timed out')));
    r.on('error', no);
    r.end();
  });
}
// quick: location known from the last half hour, so only prove the connection still works.
async function check(id, quick) {
  const p = load().find(x => x.id === id);
  if (!p) throw new Error('That proxy is no longer in your list');
  let result;
  const recent = quick && p.info && Date.now() - (p.checked || 0) < 18e5;
  try {
    const [info] = await Promise.all([recent ? p.info : getInfo(p.url), tunnel(p.url)]);
    result = { ok: true, info, error: undefined, ...(recent ? {} : { checked: Date.now() }) };
  }
  catch (e) { result = { ok: false, error: e.message }; }
  save(load().map(x => x.id === id ? { ...x, ...result } : x));
  if (!result.ok) throw new Error(`Proxy ${p.label} is not working: ${result.error}`);
  return { ...p, info: result.info };
}
async function testAll() {
  const ids = load().map(p => p.id);
  // Each lookup goes out through its own proxy, so ten at once is fine.
  await Promise.all(Array.from({ length: 10 }, async () => { for (let id; (id = ids.shift());) await check(id).catch(() => {}); }));
}
// A working proxy, preferring ones no other profile is using. Never falls back to the real IP.
async function pick(cc, busy = []) {
  let c = load().filter(p => p.ok !== false && (!cc || !p.info || p.info.cc === cc));
  c = c.map(p => [(busy.includes(p.id) ? 2 : 0) + (p.info ? 0 : 1) + Math.random() * .9, p]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  // Try three together and take the first that answers.
  for (let i = 0; i < Math.min(c.length, 12); i += 3) {
    const r = await Promise.any(c.slice(i, i + 3).map(async p => {
      const x = await check(p.id, true);
      if (cc && x.info.cc !== cc) throw new Error('Other country');
      return x;
    })).catch(() => null);
    if (r) return r;
  }
  throw new Error(load().length ? 'No working proxy matches this profile. Check the Network page.' : 'Add a proxy on the Network page first');
}
module.exports = { init, parse, add, remove, list, check, testAll, pick, getInfo, parseInfo };
