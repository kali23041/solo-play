// Creates, edits, launches and watches Android virtual devices.
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, execFile } = require('child_process');
const sdk = require('./sdk'), net = require('net'), proxies = require('./net'), geo = require('./geo');

const home = () => process.env.ANDROID_AVD_HOME || path.join(os.homedir(), '.android', 'avd');
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/;

// Preinstalled apps each level switches off. Play Store, Play services and WebView always stay on.
const G = 'com.google.android.';
const LITE = ['youtube', 'apps.youtube.music', 'music', 'videos', 'apps.photos', 'apps.maps', 'apps.docs', 'gm',
  'calendar', 'googlequicksearchbox', 'apps.wellbeing', 'apps.tachyon', 'feedback', 'projection.gearhead']
  .map(p => G + p).concat('com.android.printspooler');
const ULTRA = LITE.concat(['tts', 'contacts', 'dialer', 'apps.messaging', 'deskclock', 'calculator', 'marvin.talkback', 'apps.wallpaper',
  'syncadapters.contacts', 'syncadapters.calendar', 'apps.restore', 'onetimeinitializer', 'partnersetup', 'printservice.recommendation']
  .map(p => G + p), ['com.android.dreams.basic', 'com.android.dreams.phototable', 'com.android.egg', 'com.android.camera2', 'com.android.bips', 'com.android.wallpaper.livepicker']);
const LEVELS = { off: [], lite: LITE, ultra: ULTRA };
const SPEED = { off: '1', lite: '0.5', ultra: '0' };
const level = m => m.lite === true ? 'lite' : LEVELS[m.lite] ? m.lite : 'off';
const ANIM = ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'];

const readIni = f => Object.fromEntries(fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(l => l.includes('='))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const writeIni = (f, o) => fs.writeFileSync(f, Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');

function avdDir(name) {
  if (!NAME.test(name)) throw new Error('Invalid simulator name');
  const ini = path.join(home(), name + '.ini');
  return (fs.existsSync(ini) && readIni(ini).path) || path.join(home(), name + '.avd');
}
const metaFile = n => path.join(avdDir(n), 'soloplay.json');
const meta = n => { try { return JSON.parse(fs.readFileSync(metaFile(n), 'utf8')); } catch { return {}; } };
const setMeta = (n, patch) => fs.writeFileSync(metaFile(n), JSON.stringify({ ...meta(n), ...patch }));
const toMB = s => { const m = /^(\d+)\s*([GM]?)/i.exec(s || ''); return m ? +m[1] * (m[2].toUpperCase() === 'G' ? 1024 : 1) : 0; };

function list() {
  let files = [];
  try { files = fs.readdirSync(home()).filter(f => f.endsWith('.ini')); } catch {}
  return files.map(f => {
    const name = f.slice(0, -4);
    try {
      const m = meta(name);
      const c = readIni(path.join(avdDir(name), 'config.ini')), dir = (c['image.sysdir.1'] || '').replace(/\\/g, '/');
      return {
        name, api: (dir.match(/android-([^/]+)/) || [])[1] || '?', image: dir.replace(/^system-images\//, '').replace(/\/$/, ''),
        play: /playstore/.test(dir), ram: Math.max(1536, toMB(c['hw.ramSize'])), cores: +c['hw.cpu.ncore'] || 1,
        width: +c['hw.lcd.width'] || 0, height: +c['hw.lcd.height'] || 0, dpi: +c['hw.lcd.density'] || 0,
        disk: Math.round(toMB(c['disk.dataPartition.size']) / 1024),
        imageMissing: !fs.existsSync(path.join(sdk.sdkRoot(), dir, 'system.img')),
        lite: level(m), mute: !!m.mute, gpu: m.gpu || 'host', title: m.title || name, note: m.note || '', email: m.email || '', thumb: m.thumb || [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 999983, 7), pinned: !!m.pinned,
        lastUsed: m.lastUsed || 0, accounts: m.accounts || [], hidden: !!m.hidden, place: m.place, exit: m.exit, deviceIp: m.deviceIp, ...identity(m)
      };
    } catch { return null; }
  }).filter(Boolean);
}

const text = (s, n) => String(s || '').replace(/[\x00-\x1f=]/g, ' ').trim().slice(0, n);
const mail = s => { s = String(s || '').trim(); return /^[\w.+-]{1,64}@[\w.-]{1,80}$/.test(s) ? s : ''; };
function profile(o) {
  const title = text(o.title, 40);
  if (!title) throw new Error('Give the profile a name');
  return { title, note: text(o.note, 80), email: mail(o.email), thumb: Math.abs(Math.trunc(+o.thumb)) % 1e6 || 1, lite: LEVELS[o.lite] ? o.lite : 'off', mute: !!o.mute, gpu: o.gpu === 'software' ? 'software' : 'host', ...identity(o) };
}
// Where the profile appears to be: its exit IP, GPS position, timezone and language.
function identity(o) {
  return {
    cc: geo.known(o.cc) ? o.cc : '', ipMode: /^(direct|random|[0-9a-f]{10})$/.test(o.ipMode) ? o.ipMode : 'direct',
    locMode: ['off', 'random', 'ip'].includes(o.locMode) ? o.locMode : 'off', fresh: !!o.fresh, lang: !!o.lang
  };
}
// Folder name for a profile: readable, unique, safe on both systems.
function slug(title) {
  const base = title.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'Profile';
  for (let n = 1; ; n++) {
    const s = n > 1 ? `${base}_${n}` : base;
    if (!fs.existsSync(path.join(home(), s + '.ini')) && !fs.existsSync(path.join(home(), s + '.avd'))) return s;
  }
}

const int = (v, min, max, what) => {
  v = Math.round(+v);
  if (!(v >= min && v <= max)) throw new Error(`${what} must be between ${min} and ${max}`);
  return v;
};
const settings = o => {
  const w = int(o.width, 240, 4096, 'Width'), h = int(o.height, 240, 4096, 'Height');
  return {
    'hw.ramSize': int(o.ram, 1536, 16384, 'Memory (MB)'), 'hw.cpu.ncore': int(o.cores, 1, 16, 'CPU cores'),
    'hw.lcd.width': w, 'hw.lcd.height': h, 'hw.lcd.density': int(o.dpi, 120, 640, 'Screen density')
  };
};

function create(o) {
  const p = profile(o), name = slug(p.title);
  const dir = path.join(home(), name + '.avd'), ini = path.join(home(), name + '.ini');
  if (!sdk.installedImages().some(i => i.id === o.image)) throw new Error('That Android version is not installed yet');
  const [v, tag, abi] = o.image.split('/'), s = settings(o), skin = `${s['hw.lcd.width']}x${s['hw.lcd.height']}`;
  const cfg = {
    'AvdId': name, 'avd.ini.displayname': p.title, 'avd.ini.encoding': 'UTF-8',
    'PlayStore.enabled': 'true', 'abi.type': abi, 'hw.cpu.arch': abi === 'arm64-v8a' ? 'arm64' : abi,
    'image.sysdir.1': `system-images/${o.image}/`, 'tag.id': tag, 'tag.display': 'Google Play', 'target': v,
    ...s, 'disk.dataPartition.size': int(o.disk, 4, 64, 'Storage (GB)') + 'G',
    'skin.name': skin, 'skin.path': skin, 'showDeviceFrame': 'no', 'skin.dynamic': 'yes',
    'hw.gpu.enabled': 'yes', 'hw.gpu.mode': 'auto', 'hw.keyboard': 'yes', 'hw.mainKeys': 'no',
    'hw.sdCard': 'no', 'hw.camera.back': 'none', 'hw.camera.front': 'none', 'hw.audioInput': 'no',
    'hw.battery': 'yes', 'hw.accelerometer': 'yes', 'hw.gps': 'yes', 'hw.initialOrientation': 'portrait',
    'vm.heapSize': 256, 'fastboot.forceFastBoot': 'yes', 'fastboot.forceColdBoot': 'no'
  };
  fs.mkdirSync(dir, { recursive: true });
  writeIni(path.join(dir, 'config.ini'), cfg);
  writeIni(ini, { 'avd.ini.encoding': 'UTF-8', path: dir, 'path.rel': `avd/${name}.avd`, target: v });
  setMeta(name, p);
  if (o.count == 1) applySuggestion(name, o);
}

// Several profiles can share one downloaded Android; each keeps its own apps and accounts.
// "Randomize" in the editor: choose now so it can be shown, keep it until the profile is saved.
const suggestions = new Map();
async function suggest(cc) {
  cc = geo.known(cc) ? cc : '';
  const id = Math.random().toString(36).slice(2), s = {};
  let problem = '';
  if (proxies.list().length) {
    try {
      const p = await proxies.pick(cc, list().map(d => meta(d.name).proxy).filter(Boolean));
      Object.assign(s, { proxy: p.id, exit: p.info, place: { ...geo.placeFrom(p.info), ip: p.info.ip } });
    } catch (e) { problem = e.message; }
  } else problem = '';
  s.place ||= geo.randomPlace(cc);
  suggestions.set(id, s);
  if (suggestions.size > 50) suggestions.delete(suggestions.keys().next().value);
  return { id, ip: s.exit?.ip || '', cc: s.place.cc, city: s.place.city, tz: s.place.tz, problem };
}
// The place belongs to the modes it was chosen under; other modes choose again at start.
function applySuggestion(name, o) {
  const s = suggestions.get(o.suggestion);
  if (!s) return;
  const id = identity(o);
  setMeta(name, { ...(id.locMode !== 'off' ? { place: s.place } : {}), ...(s.proxy && id.ipMode === 'random' ? { proxy: s.proxy, exit: s.exit } : {}), deviceIp: null, rotate: false });
}
function createMany(o) {
  const n = int(o.count || 1, 1, 10, 'Number of profiles');
  for (let i = 1; i <= n; i++) create({ ...o, title: n > 1 ? `${text(o.title, 36)} ${i}` : o.title, email: n > 1 ? '' : o.email, thumb: n > 1 ? Math.floor(Math.random() * 999999) + 1 : o.thumb });
}

async function edit(o) {
  if (await serialOf(o.name)) throw new Error('Stop the simulator before changing it');
  const p = profile(o), f = path.join(avdDir(o.name), 'config.ini'), c = readIni(f), s = settings(o);
  // Saved state belongs to the old hardware; a changed spec needs one cold boot.
  if (Object.entries(s).some(([k, v]) => String(v) !== c[k])) fs.rmSync(path.join(avdDir(o.name), 'snapshots'), { recursive: true, force: true });
  if (c['hw.lcd.width'] != s['hw.lcd.width'] || c['hw.lcd.height'] != s['hw.lcd.height'])
    c['skin.name'] = c['skin.path'] = `${s['hw.lcd.width']}x${s['hw.lcd.height']}`;
  writeIni(f, { ...c, ...s, 'avd.ini.displayname': p.title });
  const m = meta(o.name), moved = ['cc', 'ipMode', 'locMode'].some(k => p[k] !== identity(m)[k]);
  setMeta(o.name, { ...p, ...(moved ? { place: null, exit: null, proxy: null, deviceIp: null } : {}) });
  applySuggestion(o.name, o);
}

async function remove(name) {
  if (starting.has(name) || await serialOf(name)) throw new Error('Stop the simulator before deleting it');
  const dir = avdDir(name);
  if (!fs.existsSync(path.join(dir, 'config.ini'))) throw new Error('Simulator not found');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(path.join(home(), name + '.ini'), { force: true });
}

// --- Running state ---
const adb = (args, t) => sdk.run(sdk.adbBin(), args, t);
const names = new Map();      // serial -> name
const starting = new Map();   // name -> { since }
const stopping = new Map();   // name -> time Stop was pressed
const errors = new Map();     // name -> last launch error
const applying = new Set();
const placed = new Set();     // serials that already got their location
const probed = new Map();     // serial -> last account check

async function running() {
  if (!fs.existsSync(sdk.adbBin())) return {};
  const lines = (await adb(['devices'])).split(/\r?\n/).map(l => l.match(/^(emulator-\d+)\s+(\S+)/)).filter(Boolean);
  for (const s of [...names.keys()]) if (!lines.some(m => m[1] === s)) { names.delete(s); placed.delete(s); probed.delete(s); }
  const out = {};
  await Promise.all(lines.map(async ([, serial, state]) => {
    try {
      if (!names.has(serial)) names.set(serial, (await adb(['-s', serial, 'emu', 'avd', 'name'], 4000)).split(/\r?\n/)[0].trim());
      const name = names.get(serial);
      const booted = state === 'device' && (await adb(['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], 4000)).trim() === '1';
      out[name] = { serial, booted };
      if (booted) { starting.delete(name); tune(name, serial); place(name, serial); probe(name, serial); }
    } catch {}
  }));
  return out;
}
const serialOf = async n => { try { return (await running())[n]?.serial; } catch { return undefined; } };

async function state() {
  const run = await running().catch(() => ({}));
  for (const [n, t] of stopping) if (!run[n] && Date.now() - t > 3000 || Date.now() - t > 90000) stopping.delete(n);
  return list().map(d => ({
    ...d, serial: run[d.name]?.serial, error: errors.get(d.name),
    status: stopping.has(d.name) || (run[d.name] && !run[d.name].booted && !starting.has(d.name)) ? 'stopping' : run[d.name]?.booted ? 'running' : run[d.name] || starting.has(d.name) ? 'starting' : 'stopped'
  }));
}

const ACCOUNT = /Account \{name=([^,}\s]+), type=com\.google\}/g;
async function probe(name, serial) {
  if (Date.now() - (probed.get(serial) || 0) < 8000) return;
  probed.set(serial, Date.now());
  try {
    const out = await adb(['-s', serial, 'shell', 'dumpsys', 'account'], 8000);
    if (!/Accounts:/.test(out)) return;
    const accounts = [...new Set([...out.matchAll(ACCOUNT)].map(m => m[1]))];
    if (JSON.stringify(accounts) !== JSON.stringify(meta(name).accounts || [])) setMeta(name, { accounts });
  } catch {}
}
async function place(name, serial, force) {
  const p = meta(name).place;
  if (placed.has(serial) && !force) return;
  placed.add(serial);
  if (!p) return;
  try {
    const sh = (...c) => adb(['-s', serial, 'shell', ...c]).catch(() => {});
    await sh('settings', 'put', 'secure', 'location_mode', '3');
    await sh('cmd', 'location', 'set-location-enabled', 'true');   // newer Android
    await sh('cmd', 'alarm', 'set-timezone', p.tz);                // newer Android; older ones use the launch flag
    for (let i = 0; i < 3; i++) await adb(['-s', serial, 'emu', 'geo', 'fix', String(p.lon), String(p.lat)]);
  } catch { placed.delete(serial); }
}

// Choose this run's exit IP and place. Throws instead of quietly using the real IP.
async function resolve(name) {
  const m = meta(name), id = identity(m);
  let { proxy, exit, place } = m, url;
  if (id.ipMode === 'direct') {
    proxy = exit = null;
    if (id.locMode === 'ip' && (id.fresh || !place)) exit = await proxies.getInfo();
  } else {
    let p;
    if (id.ipMode !== 'random') p = await proxies.check(id.ipMode, true);
    else {
      if (proxy && !id.fresh) p = await proxies.check(proxy, true).catch(() => null);
      if (p && id.cc && p.info.cc !== id.cc) p = null;
      p ||= await proxies.pick(id.cc, list().filter(d => d.name !== name).map(d => meta(d.name).proxy).concat(m.lastProxy).filter(Boolean));
    }
    if (proxy !== p.id) place = id.locMode === 'ip' ? null : place;
    proxy = p.id; exit = p.info; url = p.url;
  }
  if (id.locMode === 'off') place = null;
  else if (id.locMode === 'ip') place = exit && (id.fresh || !place || place.ip !== exit.ip) ? { ...geo.placeFrom(exit), ip: exit.ip } : place;
  else if (id.fresh || !place || (id.cc && place.cc !== id.cc)) place = geo.randomPlace(id.cc);
  setMeta(name, { proxy, exit, place, deviceIp: null });
  return { url, place, lang: id.lang && place ? place.lang : null };
}
async function shuffle(name) {
  const m = meta(name), id = identity(m);
  if (id.ipMode !== 'random' && id.locMode !== 'random') throw new Error('Set the IP or location to random first (Edit, then Identity)');
  const serial = await serialOf(name);
  setMeta(name, { ...(id.ipMode === 'random' && !serial ? { proxy: null, exit: null, lastProxy: m.proxy } : {}), ...(id.locMode === 'random' ? { place: geo.randomPlace(id.cc) } : {}), ...(serial && id.ipMode === 'random' ? { rotate: true } : {}) });
  if (serial && id.locMode === 'random') await place(name, serial, true);
  return serial ? (id.ipMode === 'random' ? 'Location updated. The IP changes on the next start.' : 'Location updated.') : 'New identity is used on the next start.';
}
// Ask from inside Android which IP the internet sees.
async function deviceIp(name) {
  const cmd = "(printf 'GET /json/?fields=status,query,countryCode,city,lat,lon,timezone HTTP/1.0\\r\\nHost: ip-api.com\\r\\n\\r\\n'; sleep 4) | nc ip-api.com 80";
  let info;
  try { info = proxies.parseInfo(await withRunning(name, ['shell', cmd], 20000)); }
  catch (e) { throw new Error(/Start/.test(e.message) ? e.message : 'Android could not reach the internet'); }
  setMeta(name, { deviceIp: info });
  return info;
}

async function tune(name, serial) {
  const m = meta(name), want = level(m), now = m.liteApplied === true ? 'lite' : m.liteApplied || 'off';
  if (applying.has(name) || want === now) return;
  applying.add(name);
  try {
    const sh = (...c) => adb(['-s', serial, 'shell', ...c]), packages = async (...f) =>
      new Set((await sh('pm', 'list', 'packages', ...f)).split(/\r?\n/).map(l => l.replace('package:', '').trim()));
    const enabled = await packages('-e');
    // Only bring back what we switched off ourselves.
    const ours = new Set(m.disabled || (now === 'lite' ? LITE : []));
    for (const p of [...ours]) if (!LEVELS[want].includes(p)) { await sh('pm', 'enable', p).catch(() => {}); ours.delete(p); }
    for (const p of LEVELS[want]) if (enabled.has(p)) await sh('pm', 'disable-user', '--user', '0', p).then(() => ours.add(p), () => {});
    for (const a of ANIM) await sh('settings', 'put', 'global', a, SPEED[want]);
    // Keep fewer apps cached in memory.
    await sh('settings', ...(want === 'ultra' ? ['put', 'global', 'activity_manager_constants', 'max_cached_processes=6'] : ['delete', 'global', 'activity_manager_constants']));
    setMeta(name, { liteApplied: want, disabled: [...ours] });
  } catch {} finally { applying.delete(name); }
}

const free = port => new Promise(ok => {
  const s = net.createServer().once('error', () => ok(false)).once('listening', () => s.close(() => ok(true)));
  s.listen(port, '127.0.0.1');
});
async function freePort() {
  for (let p = 5554; p <= 5680; p += 2) if (await free(p) && await free(p + 1)) return p;
  throw new Error('No free port for another simulator');
}

async function start(name, { wipe, cold, hidden } = {}) {
  const dir = avdDir(name);
  if (stopping.has(name)) throw new Error('It is still saving. Try again in a moment.');
  if (starting.has(name) || await serialOf(name)) return;
  errors.delete(name);
  starting.set(name, true);
  try {
    if (wipe) setMeta(name, { liteApplied: 'off', disabled: [], accounts: [], tz: null, locale: null });
    if (meta(name).rotate) setMeta(name, { rotate: false, proxy: null, exit: null, lastProxy: meta(name).proxy });
    const who = await resolve(name);
    const args = ['-avd', name, '-port', String(await freePort()), '-no-boot-anim', '-no-metrics', '-netdelay', 'none', '-netspeed', 'full'];
    // 'auto' drops to slow software rendering whenever the computer is short on memory.
    args.push('-gpu', meta(name).gpu === 'software' ? 'swiftshader_indirect' : 'host');
    if (meta(name).mute) args.push('-no-audio');
    if (wipe) args.push('-wipe-data');
    if (hidden) args.push('-no-window');
    if (who.url) args.push('-http-proxy', who.url);
    // Timezone and language are read at boot, so a change needs one full boot.
    const m = meta(name), tz = who.place?.tz || null;
    if (tz) args.push('-timezone', tz);
    if (who.lang && who.lang !== m.locale) args.push('-change-locale', who.lang);
    else if (tz !== (m.tz || null)) cold = true;
    setMeta(name, { tz, locale: who.lang || m.locale || null, hidden: !!hidden, lastUsed: Date.now() });
    if (cold) args.push('-no-snapshot-load');
    const logFile = path.join(dir, 'soloplay.log'), fd = fs.openSync(logFile, 'w');
    const child = spawn(sdk.emulatorBin(), args, { env: sdk.env(), detached: true, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    child.on('error', e => { starting.delete(name); errors.set(name, e.message); });
    child.on('exit', code => {
      starting.delete(name);
      if (!code) return;
      const log = fs.readFileSync(logFile, 'utf8').split(/\r?\n/).filter(l => /FATAL|ERROR|PANIC/.test(l));
      errors.set(name, (log.pop() || `The emulator stopped unexpectedly (code ${code})`).replace(/^.*?(FATAL|ERROR|PANIC)\s*[|:]?\s*/, ''));
    });
    child.unref();
  } catch (e) { starting.delete(name); throw e; }
}

async function stop(name) {
  const s = await serialOf(name);
  if (!s) throw new Error('The simulator is still starting. Try again in a moment.');
  stopping.set(name, Date.now());
  try { await adb(['-s', s, 'emu', 'kill'], 30000); } catch (e) { stopping.delete(name); throw e; }
}

async function withRunning(name, args, t) {
  const s = await serialOf(name);
  if (!s) throw new Error('Start the simulator first');
  return adb(['-s', s, ...args], t);
}
const installApk = (name, file) => withRunning(name, ['install', '-r', file], 300000);
const launch = (name, pkg) => withRunning(name, ['shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1']);
const openPlay = name => launch(name, 'com.android.vending');
const addAccount = name => withRunning(name, ['shell', 'am', 'start', '-a', 'android.settings.ADD_ACCOUNT_SETTINGS', '--esa', 'account_types', 'com.google']);
async function openGmail(name) {
  const gm = 'com.google.android.gm';
  await withRunning(name, ['shell', 'pm', 'enable', gm]).catch(() => {});
  setMeta(name, { disabled: (meta(name).disabled || []).filter(p => p !== gm) });
  try { await launch(name, gm); } catch { await openPlay(name); } // some versions ship without Gmail
}

// --- Live screen for the sign-in window ---
const serials = new Map();
async function quickSerial(name) {
  const c = serials.get(name);
  if (c && Date.now() - c.at < 5000) return c.serial;
  const serial = await serialOf(name);
  if (!serial) throw new Error('Not running');
  serials.set(name, { serial, at: Date.now() });
  return serial;
}
async function screen(name) {
  const serial = await quickSerial(name);
  return new Promise((ok, no) => execFile(sdk.adbBin(), ['-s', serial, 'exec-out', 'screencap', '-p'],
    { encoding: 'buffer', maxBuffer: 3e7, timeout: 10000, windowsHide: true }, (e, out) => e ? no(new Error('Screen not available')) : ok(out)));
}
const KEYS = { Backspace: 67, Enter: 66, Tab: 61, Escape: 4, ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22, Delete: 112, Home: 3 };
const num = v => { v = Math.round(+v); if (!(v >= 0 && v < 10000)) throw new Error('Bad position'); return v; };
// Turns one action into shell lines. Text is single-quoted so nothing in it can run as a command.
function inputLines(a) {
  if (a.type === 'tap') return [`input tap ${num(a.x)} ${num(a.y)}`];
  if (a.type === 'swipe') return [`input swipe ${num(a.x)} ${num(a.y)} ${num(a.x2)} ${num(a.y2)} 250`];
  if (a.type === 'key') { if (!Object.hasOwn(KEYS, a.key)) throw new Error('Unknown key'); return [`input keyevent ${KEYS[a.key]}`]; }
  if (a.type === 'text') {
    const s = String(a.text);
    if (!/^[\x20-\x7e]{1,200}$/.test(s)) throw new Error('Only plain English characters can be typed here');
    // "%s" means space to Android's input command, so a real % followed by s is sent in two parts.
    return s.split(/(?<=%)(?=s)/).map(p => `input text '${p.replace(/ /g, '%s').replace(/'/g, `'\\''`)}'`);
  }
  throw new Error('Unknown action');
}
const queues = new Map();
function input(name, a) {
  const lines = inputLines(a);
  const job = (queues.get(name) || Promise.resolve()).catch(() => {}).then(async () => {
    const serial = await quickSerial(name);
    // Sent over stdin so typed passwords never show up in the process list.
    await new Promise((ok, no) => {
      const c = spawn(sdk.adbBin(), ['-s', serial, 'shell', '-T'], { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true });
      c.on('error', no); c.on('exit', ok); c.stdin.on('error', () => {});
      c.stdin.end(lines.join('\n') + '\nexit\n');
    });
  });
  queues.set(name, job);
  return job;
}
// The empty, non-password box on Google's sign-in page.
function emailField(xml) {
  const at = (n, k) => (n.match(new RegExp(`\\s${k}="([^"]*)"`)) || [])[1] || '';
  const boxes = [...xml.matchAll(/<node\b[^>]*>/g)].map(m => m[0]).filter(n => at(n, 'class') === 'android.widget.EditText' && at(n, 'package') === 'com.google.android.gms');
  if (boxes.length !== 1 || at(boxes[0], 'password') === 'true' || at(boxes[0], 'text').includes('@')) return null;
  const b = at(boxes[0], 'bounds').match(/\d+/g);
  return b && b.length === 4 ? { x: Math.round((+b[0] + +b[2]) / 2), y: Math.round((+b[1] + +b[3]) / 2) } : null;
}
// Types the email and presses Next. Returns false while the page is not ready yet.
async function fillEmail(name) {
  const email = meta(name).email;
  if (!email) return false;
  const xml = await withRunning(name, ['shell', 'uiautomator dump /sdcard/soloplay.xml >/dev/null 2>&1; cat /sdcard/soloplay.xml; rm -f /sdcard/soloplay.xml'], 15000);
  const p = emailField(xml);
  if (!p) return false;
  await input(name, { type: 'tap', ...p });
  await new Promise(r => setTimeout(r, 700));
  await input(name, { type: 'text', text: email });
  await input(name, { type: 'key', key: 'Enter' });
  return true;
}
function setEmail(name, email) {
  if (!mail(email)) throw new Error('That email does not look right');
  avdDir(name);
  setMeta(name, { email: mail(email) });
}
const pin = (name, v) => { avdDir(name); setMeta(name, { pinned: !!v }); };
async function stopAll(onlyHidden) {
  for (const d of await state()) if (d.status === 'running' && (!onlyHidden || d.hidden)) await stop(d.name).catch(() => {});
}

module.exports = { shell: (n, c) => withRunning(n, ['shell', c], 60000), state, create: createMany, edit, remove, start, stop, stopAll, installApk, openPlay, openGmail, addAccount, suggest, screen, input, inputLines, emailField, fillEmail, setEmail, shuffle, deviceIp, pin, readIni, list };
