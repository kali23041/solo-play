// Finds or installs the pieces of the Android SDK we need. Talks to Google's
// repository directly, so neither Java nor Android Studio is required.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFile } = require('child_process');

const WIN = process.platform === 'win32';
const REPO = process.env.SOLOPLAY_REPO || 'https://dl.google.com/android/repository/';
const IMG_REPO = REPO + 'sys-img/google_apis_playstore/';
const ABI = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64';

// Lightest first. RAM is the smallest amount each version is comfortable with.
const ABIS = ABI === 'x86_64' ? ['x86_64', 'x86'] : [ABI];
const VERSIONS = [
  { api: 27, abi: 'x86', name: 'Android 8.1', note: 'Smallest, 32-bit apps only', ram: 1536 },
  { api: 28, name: 'Android 9', note: 'Lightest for most apps', ram: 1536 },
  { api: 29, name: 'Android 10', note: 'Light', ram: 1536 },
  { api: 30, name: 'Android 11', note: 'Balanced', ram: 2048 },
  { api: 33, name: 'Android 13', note: 'Newer apps', ram: 2048 },
  { api: 35, name: 'Android 15', note: 'Newest, heaviest', ram: 3072 }
].filter(v => !v.abi || ABIS.includes(v.abi)).map(v => ({ ...v, id: `android-${v.api}/google_apis_playstore/${v.abi || ABI}` }));

function sdkRoot() {
  const standard = WIN
    ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Android', 'Sdk')
    : path.join(os.homedir(), 'Library', 'Android', 'sdk');
  const found = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT].find(p => p && fs.existsSync(p));
  return found || standard;
}
const exe = (...p) => path.join(sdkRoot(), ...p) + (WIN ? '.exe' : '');
const emulatorBin = () => exe('emulator', 'emulator');
const adbBin = () => exe('platform-tools', 'adb');
const env = () => ({ ...process.env, ANDROID_HOME: sdkRoot(), ANDROID_SDK_ROOT: sdkRoot() });

function run(bin, args, timeout = 15000) {
  return new Promise((resolve, reject) =>
    execFile(bin, args, { env: env(), timeout, windowsHide: true, maxBuffer: 1e7 }, (err, out, stderr) =>
      err ? reject(new Error((stderr || out || err.message).trim())) : resolve(out)));
}

// Every installed Play Store image this computer can run, including Android Studio's.
function installedImages() {
  const base = path.join(sdkRoot(), 'system-images'), out = [];
  for (const v of ls(base)) for (const tag of ls(path.join(base, v)))
    if (tag.startsWith('google_apis_playstore')) for (const abi of ABIS)
      if (fs.existsSync(path.join(base, v, tag, abi, 'system.img'))) out.push({ id: `${v}/${tag}/${abi}`, api: v.replace('android-', ''), tag, size: dirSize(path.join(base, v, tag, abi)) });
  return out;
}
function dirSize(d) {
  return fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => {
    const p = path.join(d, e.name);
    return n + (e.isDirectory() ? dirSize(p) : e.isFile() ? fs.statSync(p).size : 0);
  }, 0);
}
function removeImage(id) {
  if (!installedImages().some(i => i.id === id)) throw new Error('That Android version is not installed');
  const base = path.join(sdkRoot(), 'system-images'), dir = path.join(base, ...id.split('/'));
  fs.rmSync(dir, { recursive: true, force: true });
  // Drop the now empty parent folders, never anything with other content.
  for (const d of [path.dirname(dir), path.dirname(path.dirname(dir))]) try { fs.rmdirSync(d); } catch { break; }
}
const ls = d => { try { return fs.readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name); } catch { return []; } };

// --- Repository manifest ---
const tagText = (s, t) => (s.match(new RegExp(`<${t}>([^<]+)</${t}>`)) || [])[1];
function parsePackage(xml, id) {
  const host = WIN ? 'windows' : 'macosx', arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  for (const m of xml.matchAll(/<remotePackage path="([^"]+)"[^>]*>([\s\S]*?)<\/remotePackage>/g)) {
    // Stable channel only
    if (m[1] !== id || (m[2].match(/channelRef ref="([^"]+)"/) || [])[1] !== 'channel-0') continue;
    const all = [...m[2].matchAll(/<archive>([\s\S]*?)<\/archive>/g)].map(a => a[1]);
    const onHost = all.filter(a => !tagText(a, 'host-os') || tagText(a, 'host-os') === host);
    const a = onHost.find(x => tagText(x, 'host-arch') === arch) || onHost.find(x => !tagText(x, 'host-arch'))
      || (WIN ? onHost.find(x => tagText(x, 'host-arch') === 'x64') : undefined);
    if (a) return { size: +tagText(a, 'size'), sha1: tagText(a, 'checksum') || (a.match(/<checksum[^>]*>([^<]+)/) || [])[1], url: tagText(a, 'url') };
  }
}
async function getText(u) {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`Google's download server returned ${r.status}`);
  return r.text();
}
let cache;
async function manifest() {
  if (cache) return cache;
  const [repo, img] = await Promise.all([getText(REPO + 'repository2-3.xml'), getText(IMG_REPO + 'sys-img2-3.xml')]);
  return (cache = { repo, img });
}
async function catalog() {
  const { repo, img } = await manifest(), done = installedImages().map(i => i.id);
  return {
    images: VERSIONS.map(v => {
      const p = parsePackage(img, `system-images;${v.id.replace(/\//g, ';')}`);
      return p && { ...v, size: p.size, installed: done.includes(v.id) };
    }).filter(Boolean),
    toolsSize: (toolsReady() ? 0 : ['emulator', 'platform-tools'].reduce((n, t) => n + (parsePackage(repo, t)?.size || 0), 0)),
    license: (repo.match(/<license id="android-sdk-license"[^>]*>([\s\S]*?)<\/license>/) || [])[1]
      ?.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  };
}
const toolsReady = () => fs.existsSync(emulatorBin()) && fs.existsSync(adbBin());

// --- Download + unpack ---
async function download(url, file, pkg, onProgress, signal) {
  const part = file + '.part';
  let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
  if (have < pkg.size) {
    const r = await fetch(url, { signal, headers: have ? { Range: `bytes=${have}-` } : {} });
    if (!r.ok) throw new Error(`Download failed (${r.status})`);
    if (r.status !== 206) have = 0;
    const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
    const failed = new Promise((_, rej) => out.once('error', rej));
    failed.catch(() => {});
    try {
      for await (const chunk of r.body) {
        if (!out.write(chunk)) await Promise.race([new Promise(ok => out.once('drain', ok)), failed]);
        onProgress((have += chunk.length) / pkg.size);
      }
    } finally {
      await Promise.race([new Promise(ok => out.end(ok)), failed]);
    }
  }
  const hash = crypto.createHash('sha1');
  for await (const c of fs.createReadStream(part)) hash.update(c);
  if (hash.digest('hex') !== pkg.sha1) { fs.rmSync(part, { force: true }); throw new Error('The download was damaged. Please try again.'); }
  fs.renameSync(part, file);
}

async function install(pkg, baseUrl, dest, label, onProgress, signal) {
  const tmp = path.join(sdkRoot(), '.soloplay-tmp');
  fs.mkdirSync(tmp, { recursive: true });
  const st = fs.statfsSync(tmp);
  if (st.bavail * st.bsize < pkg.size * 4) throw new Error(`Not enough disk space. ${label} needs about ${Math.ceil(pkg.size * 4 / 1e9)} GB free.`);
  const zip = path.join(tmp, path.basename(pkg.url)), out = zip + '.d';
  await download(baseUrl + pkg.url, zip, pkg, f => onProgress(label, f), signal);
  onProgress(`Unpacking ${label}`, null);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out);
  if (WIN) await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', out], 0);
  else await run('/usr/bin/ditto', ['-x', '-k', zip, out], 0);
  const top = ls(out).filter(d => d !== '__MACOSX');
  if (top.length !== 1) throw new Error('Unexpected package layout');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.rmSync(dest, { recursive: true, force: true });
  fs.renameSync(path.join(out, top[0]), dest);
  fs.rmSync(out, { recursive: true, force: true });
  fs.rmSync(zip, { force: true });
}

async function ensure(imageId, onProgress, signal) {
  const { repo, img } = await manifest(), root = sdkRoot();
  fs.mkdirSync(path.join(root, 'platforms'), { recursive: true }); // emulator checks this to recognise an SDK
  for (const [id, bin, label] of [['platform-tools', adbBin(), 'Device tools'], ['emulator', emulatorBin(), 'Emulator']]) {
    if (fs.existsSync(bin)) continue;
    const p = parsePackage(repo, id);
    if (!p) throw new Error(`Google has no ${label} build for this computer`);
    await install(p, REPO, path.join(root, id), label, onProgress, signal);
  }
  if (!installedImages().some(i => i.id === imageId)) {
    const v = VERSIONS.find(v => v.id === imageId);
    const p = v && parsePackage(img, `system-images;${imageId.replace(/\//g, ';')}`);
    if (!p) throw new Error('That Android version is not available');
    await install(p, IMG_REPO, path.join(root, 'system-images', ...imageId.split('/')), v.name, onProgress, signal);
  }
}

// null = ready; otherwise a message explaining what to turn on.
async function accelProblem() {
  if (!fs.existsSync(emulatorBin())) return null;
  try { await run(emulatorBin(), ['-accel-check']); return null; } catch (e) { return e.message; }
}

module.exports = { WIN, ABI, VERSIONS, sdkRoot, emulatorBin, adbBin, env, run, installedImages, removeImage, catalog, ensure, toolsReady, accelProblem, parsePackage, download };
