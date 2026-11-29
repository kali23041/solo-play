// Automations: a list of steps run on one profile after another.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const num = (k, label, min, max, def) => ({ k, label, type: 'number', min, max, def });
const txt = (k, label, required) => ({ k, label, type: 'text', required });
const CONDITIONS = [['installed', 'app is installed'], ['notInstalled', 'app is not installed'], ['open', 'app is on screen'], ['signedIn', 'Google is signed in'], ['textShown', 'text is on screen'], ['android', 'Android version is at least']];
// group is only used by the editor
const STEPS = {
  openLink: { group: 'App', label: 'Open link', fields: [txt('url', 'Link (empty uses the one above)')] },
  openApp: { group: 'App', label: 'Open app', fields: [] },
  closeApp: { group: 'App', label: 'Close app', fields: [] },
  installApk: { group: 'App', label: 'Install APK from this computer', fields: [{ k: 'file', label: 'APK', type: 'apk', required: true }] },
  clearData: { group: 'App', label: 'Clear app data', fields: [] },
  wait: { group: 'Flow', label: 'Wait', fields: [num('sec', 'Seconds (empty uses the time above)', 1, 3600), num('max', 'Up to (random, optional)', 1, 3600)] },
  if: { group: 'Flow', label: 'If', fields: [{ k: 'cond', label: 'Condition', type: 'select', options: CONDITIONS, def: 'installed' }, txt('value', 'Text or version')] },
  else: { group: 'Flow', label: 'Otherwise', fields: [] },
  repeat: { group: 'Flow', label: 'Repeat', fields: [num('times', 'Times', 1, 100, 2)] },
  end: { group: 'Flow', label: 'End', fields: [] },
  askMe: { group: 'Flow', label: 'Pause until I continue', fields: [txt('text', 'What to do')] },
  skip: { group: 'Flow', label: 'Skip this profile', fields: [txt('text', 'Reason')] },
  fail: { group: 'Flow', label: 'Mark as failed', fields: [txt('text', 'Reason')] },
  tapText: { group: 'Inside the app', label: 'Tap text', fields: [txt('text', 'Text', true)] },
  tapAt: { group: 'Inside the app', label: 'Tap position', fields: [num('x', 'Across %', 0, 100, 50), num('y', 'Down %', 0, 100, 50)] },
  swipe: { group: 'Inside the app', label: 'Swipe', fields: [{ k: 'dir', label: 'Direction', type: 'select', options: [['up', 'up'], ['down', 'down'], ['left', 'left'], ['right', 'right']], def: 'up' }] },
  type: { group: 'Inside the app', label: 'Type text', fields: [txt('text', 'Text', true)] },
  key: { group: 'Inside the app', label: 'Press key', fields: [{ k: 'key', label: 'Key', type: 'select', options: [['Back', 'Back'], ['Enter', 'Enter'], ['Home', 'Home']], def: 'Back' }] },
  waitText: { group: 'Check', label: 'Wait for text', fields: [txt('text', 'Text', true), num('sec', 'Up to seconds', 1, 300, 20)] },
  checkOpen: { group: 'Check', label: 'Check app is open and not crashed', fields: [] },
  checkText: { group: 'Check', label: 'Check text is on screen', fields: [txt('text', 'Text', true)] },
  shot: { group: 'Check', label: 'Save screenshot', fields: [] }
};
const KEY = { Back: 4, Enter: 66, Home: 3 };
const PKG = /^[A-Za-z]\w*(\.[A-Za-z]\w*)+$/;

class Skip extends Error {}
class Cancel extends Error {}

const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
function checkUrl(u) {
  let x;
  try { x = new URL(String(u).trim()); } catch { throw new Error('That link is not valid'); }
  if (!['https:', 'http:', 'market:'].includes(x.protocol)) throw new Error('Use an https or market link');
  return x;
}
// Play pages, testing opt-in pages and market links all carry the app id.
function pkgFromLink(u) {
  if (!u) return '';
  const x = checkUrl(u), id = x.searchParams.get('id') || (x.hostname === 'play.google.com' && (x.pathname.match(/^\/apps\/testing\/([^/]+)/) || [])[1]) || '';
  return PKG.test(id) ? id : '';
}

// Flat editor list -> tree
function parse(steps) {
  const root = [], stack = [{ body: root }];
  steps.forEach((s, i) => {
    const n = i + 1, top = stack[stack.length - 1];
    if (!STEPS[s.type]) throw new Error(`Step ${n} is unknown`);
    for (const f of STEPS[s.type].fields) if (f.required && !String(s[f.k] || '').trim()) throw new Error(`Step ${n} (${STEPS[s.type].label}) needs: ${f.label}`);
    if (s.type === 'if' && ['textShown', 'android'].includes(s.cond) && !String(s.value || '').trim()) throw new Error(`Step ${n} (If) needs a value`);
    if (s.type === 'openLink' && s.url) checkUrl(s.url);
    if (s.type === 'else') {
      if (top.node?.type !== 'if' || top.node.no) throw new Error(`Step ${n}: Otherwise needs an If before it`);
      top.body = top.node.no = [];
    } else if (s.type === 'end') {
      if (stack.length < 2) throw new Error(`Step ${n}: End has nothing to close`);
      stack.pop();
    } else {
      const node = { ...s, n };
      top.body.push(node);
      if (s.type === 'if') stack.push({ node, body: node.yes = [] });
      if (s.type === 'repeat') stack.push({ node, body: node.body = [] });
    }
  });
  if (stack.length > 1) throw new Error(`Step ${stack.pop().node.n} needs an End`);
  return root;
}

const clamp = (v, a, b, d) => v === '' || v == null || !isFinite(v) ? d : Math.min(b, Math.max(a, Math.round(+v)));
function clean(a) {
  const steps = (Array.isArray(a.steps) ? a.steps : []).slice(0, 200).map(s => {
    const o = { type: String(s.type) };
    for (const f of STEPS[o.type]?.fields || []) {
      if (f.type === 'number') { const v = clamp(s[f.k], f.min, f.max, f.def ?? null); if (v !== null) o[f.k] = v; }
      else if (f.type === 'select') o[f.k] = f.options.some(x => x[0] === s[f.k]) ? s[f.k] : f.def;
      else o[f.k] = String(s[f.k] || '').replace(/[\x00-\x1f]/g, ' ').slice(0, 500);
    }
    return o;
  });
  parse(steps);
  const link = String(a.link || '').trim().slice(0, 500), pkg = String(a.pkg || '').trim();
  if (link) checkUrl(link);
  if (pkg && !PKG.test(pkg)) throw new Error('The app id should look like com.company.app');
  const name = String(a.name || '').trim().slice(0, 60);
  if (!name) throw new Error('Give the automation a name');
  return {
    id: /^[0-9a-f]{8}$/.test(a.id) ? a.id : crypto.randomBytes(4).toString('hex'), name, link, pkg, steps,
    sec: clamp(a.sec, 1, 3600, 30), gap: clamp(a.gap, 0, 600, 3), loops: clamp(a.loops, 1, 50, 1), retries: clamp(a.retries, 0, 3, 0),
    skipSignedOut: a.skipSignedOut !== false, close: a.close !== false, stopOnFail: !!a.stopOnFail,
    profiles: (Array.isArray(a.profiles) ? a.profiles : []).map(String).slice(0, 200)
  };
}

const DEFAULT = {
  id: '00000001', name: 'Open my app from its Play link', sec: 30, steps: [
    { type: 'openLink' }, { type: 'wait', sec: 6 },
    { type: 'if', cond: 'installed' },
    { type: 'openApp' }, { type: 'wait', sec: 5 }, { type: 'checkOpen' }, { type: 'wait' }, { type: 'checkOpen' }, { type: 'shot' }, { type: 'closeApp' },
    { type: 'else' }, { type: 'skip', text: 'App is not installed' }, { type: 'end' }]
};

let dir;
const init = d => { dir = d; };
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return d; } };
const write = (f, v) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, f), JSON.stringify(v)); };
const list = () => read('automations.json', [clean(DEFAULT)]);
function save(a) {
  const c = clean(a), l = list(), i = l.findIndex(x => x.id === c.id);
  i < 0 ? l.push(c) : l[i] = c;
  write('automations.json', l);
  return c;
}
const remove = id => write('automations.json', list().filter(a => a.id !== id));
const history = () => read('runs.json', []);

// dev: { state, start, stop, shell, install, screen } so tests can use a pretend device.
function createRunner(dev, opts = {}) {
  const tick = opts.tick || 1000;
  let run = null, current = null, resume = null;
  const log = t => { run.log.push({ at: Date.now(), text: t }); if (run.log.length > 400) run.log.shift(); };
  const guard = () => {
    if (run.cancelled) throw new Cancel('Stopped');
    if (current?.skip) throw new Skip('Skipped by you');
    if (current && Date.now() > current.deadline) throw new Error('Took too long');
  };
  async function sleep(ms) {
    const end = Date.now() + ms;
    do {
      guard();
      while (run.paused) { if (current) current.deadline += tick; await new Promise(r => setTimeout(r, tick)); guard(); }
      await new Promise(r => setTimeout(r, Math.max(0, Math.min(tick, end - Date.now()))));
    } while (Date.now() < end);
    guard();
  }
  const device = async n => (await dev.state()).find(d => d.name === n);

  // --- What steps can ask the device ---
  function tools(name, a, item) {
    const sh = c => dev.shell(name, c), pkg = a.pkg || pkgFromLink(a.link);
    const need = () => { if (!pkg) throw new Error('Set a Play link with an app id, or type the app id'); return pkg; };
    const installed = async () => (await sh(`pm list packages --user 0 ${q(need())}`)).split(/\r?\n/).some(l => l.trim() === 'package:' + pkg);
    const front = async () => ((await sh('dumpsys activity activities')).match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*?\s([\w.]+)\//) || [])[1] || '';
    const nodes = async () => {
      const xml = await sh('uiautomator dump /sdcard/soloplay.xml >/dev/null 2>&1; cat /sdcard/soloplay.xml; rm -f /sdcard/soloplay.xml');
      const un = s => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#10;/g, ' ').replace(/&amp;/g, '&');
      return [...xml.matchAll(/<node\b[^>]*>/g)].map(m => {
        const at = k => un((m[0].match(new RegExp(`\\s${k}="([^"]*)"`)) || [])[1] || ''), b = at('bounds').match(/\d+/g) || [];
        return { text: at('text'), desc: at('content-desc'), x: (+b[0] + +b[2]) / 2, y: (+b[1] + +b[3]) / 2 };
      });
    };
    const find = async t => {
      const w = t.trim().toLowerCase(), all = await nodes(), is = f => all.find(n => f(n.text.toLowerCase()) || f(n.desc.toLowerCase()));
      return is(s => s === w) || is(s => s.includes(w));
    };
    // Touch steps act on the app being tested and its permission prompts, nothing else.
    const inApp = async () => {
      const f = await front();
      if (f !== need() && !/(permissioncontroller|packageinstaller)$/.test(f)) throw new Error(`The app is not on screen (${f || 'nothing'} is)`);
    };
    const size = async () => { const m = (await sh('wm size')).match(/(\d+)x(\d+)\s*$/m); if (!m) throw new Error('Screen size unknown'); return [+m[1], +m[2]]; };
    const cond = {
      installed, notInstalled: async () => !await installed(), open: async () => await front() === need(),
      signedIn: async () => !!(await device(name))?.accounts.length, textShown: async v => !!await find(v),
      android: async v => parseFloat(await sh('getprop ro.build.version.release')) >= parseFloat(v)
    };
    const checkOpen = async () => {
      if (await front() === need()) return;
      const crash = (await sh('logcat -b crash -d -t 60').catch(() => '')).split(/\r?\n/).filter(l => l.includes(pkg) || /Exception|Error/.test(l)).slice(0, 2).join(' ').replace(/^.*?:\s/, '').slice(0, 200);
      throw new Error((await sh(`pidof ${q(pkg)}`).catch(() => '')).trim() ? 'The app went to the background' : 'The app closed or crashed' + (crash ? ': ' + crash : ''));
    };
    return {
      openLink: async s => {
        const u = checkUrl(s.url || a.link || (pkg ? 'market://details?id=' + pkg : ''));
        const play = u.protocol === 'market:' || (u.hostname === 'play.google.com' && u.pathname === '/store/apps/details');
        const out = await sh(`am start -a android.intent.action.VIEW -d ${q(u.href)}${play ? ' -p com.android.vending' : ''}`);
        if (/Error|unable to resolve/i.test(out)) throw new Error('The link could not be opened');
      },
      openApp: async () => {
        if (!await installed()) throw new Error('App is not installed');
        const out = await sh(`monkey -p ${q(pkg)} -c android.intent.category.LAUNCHER 1 2>&1`);
        if (/No activities found|aborted/i.test(out)) throw new Error('The app has no screen to open');
      },
      closeApp: () => sh(`am force-stop ${q(need())}`),
      clearData: async () => { if (!/Success/.test(await sh(`pm clear ${q(need())}`))) throw new Error('Could not clear app data'); },
      installApk: s => dev.install(name, s.file),
      wait: s => sleep(1000 * (s.sec == null ? a.sec : s.max > s.sec ? s.sec + Math.random() * (s.max - s.sec) : s.sec)),
      askMe: async s => { run.paused = true; run.ask = s.text || 'Continue when you are ready'; log(`${item.title}: ${run.ask}`); await sleep(0); },
      skip: s => { throw new Skip(s.text || 'Skipped'); },
      fail: s => { throw new Error(s.text || 'Marked as failed'); },
      tapText: async s => { await inApp(); const n = await find(s.text); if (!n || !isFinite(n.x)) throw new Error(`"${s.text}" is not on screen`); await sh(`input tap ${Math.round(n.x)} ${Math.round(n.y)}`); },
      tapAt: async s => { await inApp(); const [w, h] = await size(); await sh(`input tap ${Math.round(w * s.x / 100)} ${Math.round(h * s.y / 100)}`); },
      swipe: async s => {
        await inApp();
        const [w, h] = await size(), p = { up: [.5, .75, .5, .25], down: [.5, .25, .5, .75], left: [.85, .5, .15, .5], right: [.15, .5, .85, .5] }[s.dir];
        await sh(`input swipe ${p.map((v, i) => Math.round(v * (i % 2 ? h : w))).join(' ')} 300`);
      },
      type: async s => { await inApp(); if (!/^[\x20-\x7e]+$/.test(s.text)) throw new Error('Only plain English characters can be typed'); for (const p of s.text.split(/(?<=%)(?=s)/)) await sh(`input text ${q(p.replace(/ /g, '%s'))}`); },
      key: async s => { await inApp(); await sh(`input keyevent ${KEY[s.key]}`); },
      waitText: async s => { const end = Date.now() + (s.sec || 20) * 1000; while (!await find(s.text)) { if (Date.now() > end) throw new Error(`"${s.text}" did not appear`); await sleep(1500); } },
      checkText: async s => { if (!await find(s.text)) throw new Error(`"${s.text}" is not on screen`); },
      checkOpen,
      shot: async () => {
        const f = path.join(run.dir, `${item.name}-${++run.shots}.png`);
        fs.mkdirSync(run.dir, { recursive: true });
        fs.writeFileSync(f, await dev.screen(name));
      },
      test: s => cond[s.cond](s.value || '')
    };
  }
  async function exec(nodes, t, item) {
    for (const s of nodes) {
      await sleep(0);
      item.step = `${s.n}. ${STEPS[s.type].label}`;
      if (s.type === 'if') { const yes = await t.test(s); log(`${item.title}: ${CONDITIONS.find(c => c[0] === s.cond)[1]}${s.value ? ` "${s.value}"` : ''}? ${yes ? 'yes' : 'no'}`); await exec(yes ? s.yes : s.no || [], t, item); }
      else if (s.type === 'repeat') for (let i = 0; i < s.times; i++) await exec(s.body, t, item);
      else await t[s.type](s);
    }
  }
  async function until(name, want, secs) {
    const end = Date.now() + secs * 1000;
    for (;;) {
      const d = await device(name);
      if (!d) throw new Error('This profile was deleted');
      if (d.status === want) return d;
      if (d.error && want === 'running') throw new Error(d.error);
      if (Date.now() > end) throw new Error(want === 'running' ? 'It did not finish starting' : 'It did not close');
      if (want === 'running') await sleep(1500); else await new Promise(r => setTimeout(r, tick));
    }
  }
  async function one(item, a, tree) {
    const finish = (status, message) => { Object.assign(item, { status, message, step: '', ended: Date.now() }); log(`${item.title}: ${status}${message ? ', ' + message : ''}`); };
    item.started = Date.now();
    let mine = false;
    try {
      let d = await device(item.name);
      if (!d) throw new Error('This profile was deleted');
      if (a.skipSignedOut && !d.accounts.length && d.status === 'stopped') throw new Skip('Not signed in to Google');
      item.status = 'running';
      item.step = 'Starting emulator';
      if (d.status === 'stopping') { await until(item.name, 'stopped', 100); d = await device(item.name); }
      if (d.status === 'stopped') { mine = true; await dev.start(item.name); }
      await until(item.name, 'running', 300);
      item.step = 'Getting ready';
      await sleep(opts.settle ?? 10000); // also lets the account check run
      d = await device(item.name);
      if (a.skipSignedOut && !d?.accounts.length) throw new Skip('Not signed in to Google');
      await dev.shell(item.name, 'input keyevent 224; wm dismiss-keyguard').catch(() => {});
      for (let attempt = 0; ; attempt++) {
        try { await exec(tree, tools(item.name, a, item), item); break; }
        catch (e) {
          if (e instanceof Skip || e instanceof Cancel || attempt >= a.retries) throw e;
          log(`${item.title}: ${e.message}. Trying again.`);
          await sleep(3000);
        }
      }
      finish('passed', '');
    } catch (e) {
      finish(e instanceof Skip ? 'skipped' : e instanceof Cancel ? 'stopped' : 'failed', e.message);
      if (e instanceof Cancel) throw e;
    } finally {
      // Close even when the step failed or the run was stopped.
      const d = await device(item.name).catch(() => null);
      if (d && d.status !== 'stopped' && (mine || a.close) && item.step !== undefined && (a.close || run.cancelled)) {
        current = null;
        const was = run.paused; run.paused = false;
        for (let i = 0; i < 60; i++) { try { await dev.stop(item.name); break; } catch { if ((await device(item.name).catch(() => null))?.status === 'stopped') break; await new Promise(r => setTimeout(r, tick)); } }
        await until(item.name, 'stopped', 100).catch(() => {});
        run.paused = was && !run.cancelled;
      }
    }
  }
  function item(d, loop) { return { key: crypto.randomBytes(4).toString('hex'), name: d.name, title: d.title, thumb: d.thumb, loop, status: 'waiting', step: '', message: '' }; }
  async function start(raw, names) {
    if (run?.active) throw new Error('An automation is already running');
    const a = clean(raw), tree = parse(a.steps);
    if (!tree.length) throw new Error('Add at least one step');
    const uses = JSON.stringify(a.steps);
    if (!a.pkg && !pkgFromLink(a.link) && /openApp|closeApp|clearData|checkOpen|nstalled|"open"|tap|swipe|"type":"type"|"key"/.test(uses)) throw new Error('Enter a Play link that contains the app id, or type the app id');
    if (a.steps.some(s => s.type === 'openLink' && !s.url) && !a.link && !a.pkg) throw new Error('Enter the Play link');
    const all = await dev.state(), ds = names.map(n => all.find(d => d.name === n)).filter(Boolean);
    if (!ds.length) throw new Error('Choose at least one profile');
    const id = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    run = { id, name: a.name, active: true, paused: false, ask: '', cancelled: false, started: Date.now(), log: [], shots: 0, dir: path.join(opts.dir || dir, 'runs', id), items: [] };
    for (let l = 1; l <= a.loops; l++) run.items.push(...ds.map(d => item(d, l)));
    run.loops = a.loops;
    opts.onActive?.(true);
    run.done = (async () => {
      try {
        for (let i = 0; i < run.items.length; i++) { // items can be added while running
          const it = run.items[i];
          if (it.status !== 'waiting') continue;
          current = { key: it.key, deadline: Date.now() + (30 * 60 + a.sec) * 1000 };
          await one(it, a, tree);
          current = null;
          if (a.stopOnFail && it.status === 'failed') { run.items.forEach(x => x.status === 'waiting' && Object.assign(x, { status: 'stopped', message: 'Stopped after a failure' })); break; }
          if (run.items.slice(i + 1).some(x => x.status === 'waiting')) await sleep(a.gap * 1000);
        }
      } catch (e) { if (!(e instanceof Cancel)) log('Error: ' + e.message); }
      current = null;
      run.items.forEach(x => { if (x.status === 'waiting' || x.status === 'running') x.status = 'stopped'; });
      Object.assign(run, { active: false, paused: false, ended: Date.now() });
      opts.onActive?.(false);
      if (dir) { const { done, ...r } = run; write('runs.json', [r, ...history()].slice(0, 30)); }
    })();
  }
  return {
    start,
    get: () => { if (!run) return null; const { done, ...r } = run; return r; },
    wait: () => run?.done,
    pause: v => { if (run?.active) { run.paused = !!v; if (!v) run.ask = ''; } },
    cancel: () => { if (run?.active) { run.cancelled = true; run.paused = false; } },
    skip: () => { if (current) { current.skip = true; run.paused = false; run.ask = ''; } },
    async add(names) {
      if (!run?.active) throw new Error('Nothing is running');
      const all = await dev.state();
      for (const n of names) { const d = all.find(x => x.name === n); if (d) run.items.push(item(d, run.loops)); }
    },
    drop: key => { const x = run?.items.find(i => i.key === key); if (x?.status === 'waiting') run.items.splice(run.items.indexOf(x), 1); }
  };
}
const csv = r => [['Profile', 'Loop', 'Result', 'Details', 'Started', 'Seconds'], ...r.items.map(i => [i.title, i.loop, i.status, i.message, i.started ? new Date(i.started).toISOString() : '', i.started && i.ended ? Math.round((i.ended - i.started) / 1000) : ''])]
  .map(l => l.map(c => { c = String(c ?? ''); if (/^[=+\-@]/.test(c)) c = "'" + c; return `"${c.replace(/"/g, '""')}"`; }).join(',')).join('\r\n');

module.exports = { STEPS, init, list, save, remove, history, parse, clean, pkgFromLink, createRunner, csv, DEFAULT };
