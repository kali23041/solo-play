const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], f = $('#form');
const el = (tag, props = {}, ...kids) => { const { aria, ...p } = props, e = Object.assign(document.createElement(tag), p); for (const k in aria) e.setAttribute('aria-' + k, aria[k]); e.append(...kids.filter(k => k || k === '')); return e; };
const art = n => { const d = el('div', { className: 'art' }); d.innerHTML = thumb(n); return d; };
const gb = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB';
const ramText = m => m >= 1024 ? (m / 1024).toFixed(m % 1024 ? 1 : 0) + ' GB' : m + ' MB';
const ANDROID = { 27: 'Android 8.1', 28: 'Android 9', 29: 'Android 10', 30: 'Android 11', 31: 'Android 12', 32: 'Android 12L', 33: 'Android 13', 34: 'Android 14', 35: 'Android 15', 36: 'Android 16', 37: 'Android 17' };
const vName = api => ANDROID[parseInt(api)] || 'API ' + api;
const LITE = { ultra: 'Ultra light', lite: 'Lite' };
const STATUS = { running: 'Running', starting: 'Starting…', stopping: 'Saving…', stopped: 'Stopped' };
const SCREENS = [['540x960x240', '540 × 960, lightest'], ['720x1280x320', '720 × 1280, phone'], ['1080x1920x420', '1080 × 1920, sharp'], ['1280x800x213', '1280 × 800, tablet'], ['1280x720x240', '1280 × 720, landscape']];
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return !t ? 'Never opened' : m < 2 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
document.body.classList.add(api.platform === 'darwin' ? 'mac' : 'other');
$('#kbd').textContent = api.platform === 'darwin' ? '⌘F' : 'Ctrl F';
const sleep = t => new Promise(r => setTimeout(r, t));
let info, cat, countries = [], proxyList = [], editing, busy = false, lastDraw = '', devices = [], chosenArt, filter = 'all', suggestion = '';

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 5500); }
async function act(name, arg) { try { return await api.call(name, arg); } catch (e) { toast(e.message); } finally { refresh(); } }

// ---------- Profiles ----------
function draw(devs) {
  devices = devs;
  const q = $('#search').value.trim().toLowerCase(), flt = filter;
  const key = JSON.stringify([devs, q, flt, Math.floor(Date.now() / 3e5)]);
  if (key === lastDraw || $('.menu[open]')) return;
  lastDraw = key;
  const live = devs.filter(d => d.status !== 'stopped');
  $('#stat').textContent = live.length ? `${live.length} running, up to ${ramText(live.reduce((n, d) => n + d.ram, 0))}` : 'Nothing running';
  $('#stopAll').hidden = !live.length;
  $('#nHome').textContent = devs.length || '';
  drawSide();
  const left = needLogin().length, sa = $('#signAll');
  sa.hidden = !left;
  sa.replaceChildren(icon('user'), `Sign in all (${left})`);
  const shown = devs.filter(d => (!q || [d.title, d.note, d.email, ...d.accounts].join(' ').toLowerCase().includes(q))
    && (flt === 'all' || (flt === 'running' ? d.status !== 'stopped' : flt === 'in' ? d.accounts.length : !d.accounts.length)))
    .sort((a, b) => (b.status !== 'stopped') - (a.status !== 'stopped') || b.pinned - a.pinned || b.lastUsed - a.lastUsed || a.title.localeCompare(b.title));
  $('#list').replaceChildren(...shown.map(card));
  if (!devs.length) $('#list').replaceChildren(el('div', { className: 'empty' }, art(9), el('h2', { textContent: 'Make your first profile' }),
    el('p', { textContent: 'A profile is its own Android device with its own apps, Google account, IP and location.' }),
    el('button', { className: 'primary', textContent: 'New profile', onclick: () => openCreate() })));
  else if (!shown.length) $('#list').replaceChildren(el('div', { className: 'empty' }, el('p', { textContent: 'No profile matches.' })));
  drawAndroids();
}
function drawSide() {
  const l = devices.slice().sort((a, b) => b.pinned - a.pinned || b.lastUsed - a.lastUsed).slice(0, 12);
  $('#side').replaceChildren(...l.map(d => el('button', { className: 'dev ' + d.status, title: d.accounts[0] || 'No Google account', onclick: () => {
    go('home'); $('#search').value = ''; setFilter('all');
    const c = $$('.card').find(x => x.dataset.name === d.name);
    if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1400); }
  } }, art(d.thumb), el('span', { textContent: d.title }), d.pinned && icon('pin'), el('i'))));
}
function setFilter(v) { filter = v; $$('#chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.filter === v)); draw(devices); }
$$('#chips button').forEach(b => b.onclick = () => setFilter(b.dataset.filter));
function card(d) {
  const arg = { name: d.name, title: d.title };
  const b = (textContent, fn, extra = {}) => el('button', { textContent, onclick: e => { e.target.closest('details')?.removeAttribute('open'); typeof fn === 'string' ? act(fn, arg) : fn(); }, ...extra });
  const on = d.status === 'running', off = d.status === 'stopped', mail = d.accounts[0];
  const random = d.ipMode === 'random' || d.locMode === 'random';
  const main = off ? b('Start', 'start', { className: 'primary', disabled: d.imageMissing }) : b('Stop', 'stop', { disabled: !on });
  main.prepend(icon(off ? 'play' : 'stop'));
  const menu = el('details', { className: 'menu' }, el('summary', { title: 'More', aria: { label: 'More' } }, icon('dots')), el('div', {},
    on && d.play && b('Open Play Store', 'play'), on && b('Open Gmail', 'gmail'),
    on && b('Install APK', async () => { if (await act('apk', arg)) toast('App installed'); }),
    on && b('Save screenshot', async () => { if (await act('shot', arg)) toast('Screenshot saved'); }),
    on && b('Check IP', async () => { toast('Checking from inside Android…'); const i = await act('deviceIp', arg); if (i) toast(`${d.title}: ${i.ip}, ${i.city}, ${i.cc}`); }),
    random && b('Randomize', async () => { const m = await act('shuffle', arg); if (m) toast(m); }),
    off && b('Edit', () => openEdit(d)), b('Duplicate', () => openCreate(d)),
    off && b('Reset', 'wipe', { disabled: d.imageMissing }), off && b('Delete', 'remove', { className: 'danger' })));
  const tags = [];
  if (d.deviceIp) tags.push(el('span', { className: d.exit && d.exit.ip !== d.deviceIp.ip ? 'bad' : 'good', textContent: `${d.deviceIp.ip} ${d.deviceIp.cc}`, title: d.exit && d.exit.ip !== d.deviceIp.ip ? `Proxy reported ${d.exit.ip}. Some proxies change IP on every connection.` : 'Checked from inside Android' }));
  else if (d.exit && d.ipMode !== 'direct') tags.push(el('span', { textContent: `IP ${d.exit.ip} ${d.exit.cc}` }));
  else if (d.ipMode !== 'direct') tags.push(el('span', { textContent: d.ipMode === 'random' ? 'Random IP' : 'Fixed proxy' }));
  if (d.place) tags.push(el('span', { textContent: `${d.place.city}, ${d.place.cc}` }));
  else if (d.locMode === 'random') tags.push(el('span', { textContent: 'Random location' }));
  else if (d.locMode === 'ip') tags.push(el('span', { textContent: 'Location follows IP' }));
  const err = d.imageMissing ? 'Its Android version is no longer installed.' : d.error;
  const tile = el('article', { className: `card ${d.status}` }, art(d.thumb),
    el('span', { className: 'pill', textContent: STATUS[d.status] + (on && d.hidden ? ', no window' : '') }),
    el('button', { className: 'pin', textContent: d.pinned ? 'Pinned' : 'Pin', aria: { pressed: d.pinned }, onclick: () => act('pin', { name: d.name, value: !d.pinned }) }),
    el('div', { className: 'body' }, el('h3', { textContent: d.title }),
      el('div', { className: 'acct' + (mail ? '' : ' none') }, mail && el('b', { textContent: mail[0].toUpperCase() }),
        el('span', { textContent: mail ? mail + (d.accounts.length > 1 ? ` and ${d.accounts.length - 1} more` : '') : d.email ? d.email + ', not signed in' : 'No Google account', title: d.accounts.join('\n') || d.email }),
        el('button', { textContent: mail ? 'Add' : 'Sign in', disabled: d.imageMissing || !d.play || !(on || off), onclick: () => openLogin(d) })),
      el('p', { textContent: [vName(d.api), ramText(d.ram), LITE[d.lite], !d.play && 'No Play Store', ago(d.lastUsed)].filter(Boolean).join('  ·  ') }),
      d.note && el('p', { textContent: d.note }), tags.length && el('div', { className: 'tags' }, ...tags),
      err && el('p', { className: 'err', textContent: err }), el('div', { className: 'foot' }, main, menu)));
  tile.dataset.name = d.name;
  return tile;
}
document.addEventListener('click', e => $$('.menu[open]').forEach(m => m.contains(e.target) || m.removeAttribute('open')));
async function refresh() { try { draw(await api.call('state')); } catch (e) { toast(e.message); } }
(async function poll() { if (!document.hidden) await refresh(); setTimeout(poll, 3000); })();
document.addEventListener('visibilitychange', () => document.hidden || refresh());
$('#search').oninput = () => { if ($('#home').hidden) go('home'); draw(devices); };
addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && !$('dialog[open]')) { e.preventDefault(); foldSide(false); $('#search').select(); $('#search').focus(); } });
const remember = (k, v) => { try { return v === undefined ? localStorage[k] : localStorage[k] = v; } catch {} };
function foldSide(v) { document.body.classList.toggle('folded', v); $('#unfold').hidden = !v; remember('folded', v ? '1' : ''); }
$('#fold').onclick = () => foldSide(true); $('#unfold').onclick = () => foldSide(false);
foldSide(remember('folded') === '1');
$('#secFold').onclick = e => { $('#side').hidden = !$('#side').hidden; e.currentTarget.classList.toggle('shut', $('#side').hidden); };
$('#secNew').onclick = () => openCreate();
$$('[data-win]').forEach(b => b.onclick = () => api.call('window', { do: b.dataset.win }));
$('#stopAll').onclick = () => act('stopAll');

// Back and forward between pages
const trail = ['home'];
let spot = 0;
function showView(v) {
  $$('nav button').forEach(x => x.dataset.view === v ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
  for (const s of ['home', 'auto', 'os', 'net']) $('#' + s).hidden = s !== v;
  $('#back').disabled = spot === 0; $('#fwd').disabled = spot === trail.length - 1;
  $('.scroll').scrollTo(0, 0);
  if (v === 'auto') loadAutos();
  if (v === 'net') loadProxies();
  if (v === 'os') loadInfo();
}
function go(v) { if (trail[spot] === v) return; trail.splice(++spot, Infinity, v); showView(v); }
$('#back').onclick = () => showView(trail[--spot]);
$('#fwd').onclick = () => showView(trail[++spot]);
$$('nav button').forEach(b => b.onclick = () => go(b.dataset.view));

// ---------- Android ----------
async function loadInfo() {
  info = await api.call('info');
  $('#nOs').textContent = info.images.length || '';
  drawAndroids();
  $('#notice').hidden = !info.accel;
  if (info.accel) $('#notice').textContent = (info.win
    ? 'Hardware acceleration is off, so simulators cannot run well. Turn on virtualization in your BIOS, then enable "Windows Hypervisor Platform" in Windows Features and restart.'
    : 'Hardware acceleration is not available on this Mac.') + '\n' + info.accel;
}
function drawAndroids() {
  if (!info) return;
  $('#androids').replaceChildren(...info.images.map(i => {
    const n = devices.filter(d => d.image === i.id).length;
    return el('div', { className: 'rowitem' }, el('b', { textContent: vName(i.api) }), el('span', { textContent: `API ${i.api}, ${gb(i.size)} on disk, used by ${n} profile${n === 1 ? '' : 's'}` }),
      el('button', { textContent: 'Delete', className: 'quiet', onclick: async () => { await act('removeImage', { image: i.id, title: vName(i.api) }); loadInfo(); } }),
      el('button', { textContent: 'Create profile', onclick: () => openCreate({ image: i.id }) }));
  }));
  if (!info.images.length) $('#androids').replaceChildren(el('p', { className: 'lead', textContent: 'Nothing downloaded yet. Create a profile to download one.' }));
}

// ---------- Network ----------
async function loadProxies() {
  proxyList = await api.call('proxies');
  $('#testAll').disabled = !proxyList.length;
  $('#proxies').replaceChildren(...proxyList.map(p => el('div', { className: 'rowitem' }, el('b', { textContent: p.label }),
    el('span', { className: p.ok ? 'good' : p.ok === false ? 'bad' : '', textContent: p.ok ? `Working, ${p.info.ip}, ${p.info.city}, ${p.info.cc}` : p.ok === false ? p.error : 'Not tested' }),
    el('button', { className: 'quiet', textContent: 'Test', onclick: async e => { e.target.disabled = true; await act('testProxy', { id: p.id }); loadProxies(); } }),
    el('button', { className: 'quiet', textContent: 'Remove', onclick: async () => { await act('removeProxy', { id: p.id }); loadProxies(); } }))));
}
$('#proxyForm').onsubmit = async e => {
  e.preventDefault();
  try { await api.call('addProxies', { text: e.target.text.value }); e.target.reset(); } catch (er) { toast(er.message); }
  for (let i = 0; i < 8 && !$('#net').hidden; i++) { await loadProxies(); if (proxyList.every(p => p.ok !== undefined)) break; await sleep(2000); }
};
$('#testAll').onclick = async e => { e.target.disabled = true; e.target.textContent = 'Testing…'; await act('testProxies'); e.target.textContent = 'Test all'; loadProxies(); };

// ---------- Create and edit ----------
function tab(name) {
  $$('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === name));
  $$('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== name);
}
$$('.tabs button').forEach(b => b.onclick = () => tab(b.dataset.tab));
f.addEventListener('invalid', e => { const p = e.target.closest('[data-pane]'); if (p?.hidden) { tab(p.dataset.pane); e.target.focus(); } }, true);

function setArt(n) {
  chosenArt = n;
  $('#preview').innerHTML = thumb(n);
  $$('#arts button').forEach(b => b.setAttribute('aria-pressed', +b.value === n));
}
function fillArts(n) {
  const list = thumbChoices(12);
  if (n) list[0] = n;
  $('#arts').replaceChildren(...list.map(v => { const b = el('button', { type: 'button', value: v, title: 'Use this picture', onclick: () => setArt(v) }); b.innerHTML = thumb(v); return b; }));
  setArt(list[0]);
}
$('#shuffleArt').onclick = () => fillArts();

function fillSelects(cur = {}) {
  const opts = (n, list, v) => {
    if (v && !list.some(o => o[0] == v[0])) list = [v, ...list];
    f[n].replaceChildren(...list.map(([value, textContent]) => el('option', { value, textContent })));
    if (v) f[n].value = v[0];
  };
  opts('ram', [1536, 2048, 3072, 4096, 6144].filter(m => m === 1536 || m <= info.ram / 2).map(m => [m, ramText(m)]), cur.ram && [cur.ram, ramText(cur.ram)]);
  opts('cores', [1, 2, 4, 6].filter(c => c <= info.cores).map(c => [c, String(c)]), cur.cores && [cur.cores, String(cur.cores)]);
  opts('screen', SCREENS, cur.width && [`${cur.width}x${cur.height}x${cur.dpi}`, `${cur.width} × ${cur.height}`]);
  opts('cc', [['', 'Anywhere'], ...countries.map(c => [c.cc, c.name])], cur.cc && [cur.cc, cur.cc]);
  opts('ipMode', [['direct', 'My own IP'], ['random', 'Random from my proxies'], ...proxyList.map(p => [p.id, p.label + (p.info ? ` (${p.info.cc})` : '')])], cur.ipMode && [cur.ipMode, 'Removed proxy']);
  f.locMode.value = cur.locMode || 'off'; f.fresh.checked = !!cur.fresh; f.lang.checked = !!cur.lang;
}
const RAND = 'Leaves this device on your own IP and location.';
function clearRand(msg = '') { suggestion = ''; $('#randOut').textContent = msg || RAND; $('#randOut').className = ''; }
const kept = d => [d.place && `${d.place.city}, ${d.place.cc}`, d.exit && d.ipMode !== 'direct' && `IP ${d.exit.ip}`].filter(Boolean).join('  ·  ');
$('#randId').onclick = async e => {
  const btn = e.currentTarget, n = +f.count.value;
  btn.disabled = true; $('#randOut').textContent = proxyList.length ? 'Finding a working IP…' : 'Choosing a place…';
  try {
    const s = await api.call('identity', { cc: f.cc.value });
    suggestion = s.id;
    f.locMode.value = s.ip ? 'ip' : 'random';
    if (s.ip) f.ipMode.value = 'random';
    f.fresh.checked = false;
    $('#randOut').textContent = (!editing && n > 1 ? `Each of the ${n} devices gets its own random ${s.ip ? 'IP and place' : 'place'}.` : `${s.city}, ${s.cc}  ·  ${s.ip ? 'IP ' + s.ip : 'your own IP'}  ·  ${s.tz}`) + (s.problem ? ' ' + s.problem : '');
    $('#randOut').className = s.problem ? 'warn' : 'good';
  } catch (er) { clearRand(er.message); } finally { btn.disabled = false; }
};
// Changing the choice by hand drops the random pick.
for (const k of ['cc', 'ipMode', 'locMode']) f.elements[k].addEventListener('change', () => clearRand(f.locMode.value === 'off' && f.ipMode.value === 'direct' ? '' : 'Chosen when the device starts.'));
async function prepare() {
  clearRand();
  f.reset();
  await loadInfo();
  [countries, proxyList] = await Promise.all([api.call('countries'), api.call('proxies')]);
}
function show(title, submit) {
  $('#dlgTitle').textContent = title; $('#submit').textContent = submit;
  $('#formErr').hidden = $('#progress').hidden = true;
  $('#createOnly').hidden = $('#diskField').hidden = $('#countField').hidden = !!editing;
  tab('look');
  $('#dlg').showModal();
  f.elements.title.focus();
}
function setBusy(b) {
  busy = b;
  f.querySelectorAll('input,select,#submit').forEach(e => e.disabled = b);
  $('#cancel').textContent = b ? 'Pause' : 'Cancel';
}
async function openCreate(from = {}) {
  editing = null;
  await prepare();
  fillSelects(from.ram ? from : { ram: 1536, cores: Math.min(2, info.cores), width: 720, height: 1280, dpi: 320 });
  f.lite.value = from.lite || 'ultra'; f.mute.checked = !!from.mute; f.gpu.value = from.gpu || 'host';
  f.disk.value = [6, 8, 16, 32].includes(from.disk) ? from.disk : 6;
  f.elements.title.value = from.title ? (from.title + ' copy').slice(0, 40) : '';
  fillArts();
  $('#licenseBox').hidden = true;
  $('#versions').replaceChildren(el('p', { textContent: 'Loading versions…' }));
  show(from.title ? 'Duplicate ' + from.title : 'New profile', 'Create');
  let err;
  try { cat = await api.call('catalog'); } catch { cat = null; err = 'Could not reach Google, so only installed versions are listed.'; }
  const list = (cat?.images || []).slice();
  for (const i of info.images) if (!list.some(x => x.id === i.id)) list.push({ id: i.id, name: vName(i.api), note: i.tag.includes('16k') ? `API ${i.api}, 16K pages` : `API ${i.api}`, installed: true, ram: Math.min(parseInt(i.api) > 34 ? 3072 : 2048, info.ram / 2) });
  const first = list.find(x => x.id === from.image) || list.find(x => x.installed && x.ram < 2048) || list[0];
  $('#versions').replaceChildren(...list.map(v => el('label', {},
    el('input', { type: 'radio', name: 'image', value: v.id, required: true, checked: v === first, onchange: () => pick(v, true) }),
    el('span', {}, el('b', { textContent: v.name }), v.note), el('span', { textContent: v.installed ? 'Installed' : gb(v.size) + ' download' }))));
  if (!list.length) $('#versions').replaceChildren(el('p', { textContent: 'No versions available. Check your connection.' }));
  else pick(first, !from.ram);
  if (err) { $('#formErr').textContent = err; $('#formErr').hidden = false; }
}
function pick(v, setRam) {
  if (setRam && [...f.ram.options].some(o => o.value == v.ram)) f.ram.value = v.ram;
  const dl = (v.installed ? 0 : v.size) + (cat?.toolsSize || 0);
  $('#submit').textContent = dl ? `Download ${gb(dl)} and create` : 'Create';
  $('#licenseBox').hidden = !dl || cat.accepted;
  f.accept.required = !$('#licenseBox').hidden;
  $('#license').textContent = cat?.license || '';
}
async function openEdit(d) {
  await prepare();
  editing = d;
  fillSelects(d);
  f.lite.value = d.lite; f.elements.title.value = d.title; f.note.value = d.note; f.email.value = d.email; f.mute.checked = d.mute; f.gpu.value = d.gpu;
  fillArts(d.thumb);
  $('#licenseBox').hidden = true; f.accept.required = false;
  $('#versions').replaceChildren();
  if (kept(d)) clearRand('Now: ' + kept(d)); else if (d.ipMode !== 'direct' || d.locMode !== 'off') clearRand('Chosen when the device starts.');
  show('Edit ' + d.title, 'Save');
}
f.onsubmit = async e => {
  e.preventDefault();
  if (busy) return;
  const [width, height, dpi] = f.screen.value.split('x').map(Number);
  const o = { name: editing?.name, title: f.elements.title.value, note: f.note.value, email: f.email.value, thumb: chosenArt, count: +f.count.value, image: f.image?.value, ram: +f.ram.value, cores: +f.cores.value, width, height, dpi, disk: +f.disk.value,
    lite: f.lite.value, mute: f.mute.checked, gpu: f.gpu.value, accept: f.accept.checked, cc: f.cc.value, ipMode: f.ipMode.value, locMode: f.locMode.value, fresh: f.fresh.checked, lang: f.elements.lang.checked, suggestion };
  $('#formErr').hidden = true;
  if (o.ipMode === 'random' && !proxyList.length) { tab('identity'); $('#formErr').textContent = 'Add a proxy on the Network page before choosing a random IP.'; $('#formErr').hidden = false; return; }
  setBusy(true);
  try { await api.call(editing ? 'edit' : 'create', o); $('#dlg').close(); loadInfo(); refresh(); }
  catch (er) { $('#formErr').textContent = er.message; $('#formErr').hidden = false; }
  finally { setBusy(false); $('#progress').hidden = true; }
};
$('#cancel').onclick = () => busy ? api.call('cancel') : $('#dlg').close();
$('#dlg').addEventListener('cancel', e => { if (busy) e.preventDefault(); });
$('#new').onclick = () => openCreate();
api.onProgress(p => {
  $('#progress').hidden = false;
  $('#progress i').style.width = (p.fraction === null ? 100 : p.fraction * 100) + '%';
  $('#progress p').textContent = p.fraction === null ? p.label + '…' : `${p.label}: ${Math.round(p.fraction * 100)}%`;
});

// ---------- Google sign-in ----------
let login; // { name, before, own, id }
const now = n => devices.find(d => d.name === n);
const needLogin = () => devices.filter(d => d.play && !d.accounts.length && !d.imageMissing && (d.status === 'stopped' || d.status === 'running'));
$('#signAll').onclick = () => { const names = needLogin().map(d => d.name); if (names.length) openLogin(now(names[0]), { names, i: 0, done: 0 }); };
async function openLogin(d, queue) {
  const me = login = { name: d.name, title: d.title, before: d.accounts.length, own: d.status === 'stopped', queue };
  $('#loginCount').hidden = $('#loginSkip').hidden = !queue;
  if (queue) $('#loginCount').textContent = `${queue.i + 1} of ${queue.names.length}`;
  $('#loginClose').textContent = queue ? 'Finish' : 'Close';
  $('#loginEmail').value = d.email || ''; $('#loginType').value = '';
  $('#loginTitle').textContent = 'Google account for ' + d.title;
  $('#loginState').textContent = '';
  $('#screen').removeAttribute('src');
  $('#screenMsg').hidden = false; $('#screenMsg').textContent = 'Starting in the background…';
  loginReady(false);
  if (!$('#login').open) $('#login').showModal();
  try {
    if (me.own) await api.call('start', { name: d.name, hidden: true });
    await waitFor(me, 'running');
    if (login !== me) return;
    loginReady(true);
    $('#screenMsg').textContent = 'Opening Google sign-in…';
    await signInScreen(me);
    streamScreen(me);
    autoEmail(me);
    watchAccount(me);
  } catch (e) { if (login === me) { $('#screenMsg').hidden = false; $('#screenMsg').textContent = e.message; } }
}
const loginReady = on => ['#loginFill', '#loginAgain', '#loginGmail', '#loginWindow', '#keyBack', '#keyHome'].forEach(s => $(s).disabled = !on);
async function waitFor(me, status, background) {
  for (let i = 0; i < 120; i++) {
    const list = await api.call('state'), d = list.find(x => x.name === me.name);
    draw(list);
    if (!d) throw new Error('This profile was deleted');
    if (d.status === status) return;
    if (d.error) throw new Error(d.error);
    if (!background && login !== me && status === 'running') return;
    await sleep(1500);
  }
  throw new Error('It is taking too long. Close this and try again.');
}
// Right after boot Android may not answer yet, so try a few times before falling back to Gmail.
async function signInScreen(me) {
  for (let i = 0; i < 3; i++) {
    try { return await api.call('addAccount', { name: me.name }); } catch { await sleep(2500); }
    if (login !== me) return;
  }
  await api.call('gmail', { name: me.name });
}
async function streamScreen(me) {
  let fails = 0;
  while (login === me) {
    try { const src = await api.call('screen', { name: me.name }); if (login !== me) return; $('#screen').src = src; $('#screenMsg').hidden = true; fails = 0; }
    catch { if (++fails > 8) { $('#screen').removeAttribute('src'); $('#screenMsg').hidden = false; $('#screenMsg').textContent = 'The screen is not available. Try the full window.'; return; } }
    await sleep(fails ? 1200 : 350);
  }
}
async function watchAccount(me) {
  while (login === me) {
    const a = now(me.name)?.accounts || [];
    if (a.length > me.before) { $('#loginState').textContent = 'Signed in as ' + a[a.length - 1]; if (me.queue && !me.done) { me.queue.done++; setTimeout(() => nextLogin(me), 2500); } me.done = true; }
    await sleep(2000);
  }
}
// Google's page takes a while to load, so keep looking for its email box until it appears.
async function autoEmail(me) {
  for (let i = 0; i < 25 && login === me && !me.touched; i++) {
    if (now(me.name)?.email && await api.call('fillEmail', { name: me.name }).catch(() => false)) {
      if (login === me) { $('#loginState').textContent = 'Email filled in. Now enter the password.'; $('#loginType').focus(); }
      return;
    }
    await sleep(1500);
  }
}
$('#loginFill').onclick = async () => {
  const me = login;
  if (!me) return;
  me.touched = true;
  try {
    await api.call('setEmail', { name: me.name, email: $('#loginEmail').value });
    if (await api.call('fillEmail', { name: me.name })) { $('#loginState').textContent = 'Email filled in. Now enter the password.'; $('#loginType').focus(); }
    else toast('The email box is not on screen yet. Try again in a moment.');
  } catch (e) { toast(e.message); }
};
$('#loginType').onkeydown = e => {
  if (e.key !== 'Enter' || !login) return;
  e.preventDefault();
  const text = e.target.value;
  if (text) send({ type: 'text', text });
  send({ type: 'key', key: 'Enter' });
  e.target.value = '';
};
// Stops a device this popup started, even if it is still booting.
async function stopOwn(me) {
  if (!me?.own) return;
  try { await api.call('stop', { name: me.name }); }
  catch { await waitFor(me, 'running', true).then(() => api.call('stop', { name: me.name })).catch(() => {}); }
  refresh();
}
async function nextLogin(me) {
  if (login !== me) return;
  login = null;
  const q = me.queue;
  loginReady(false);
  $('#loginSkip').disabled = true;
  $('#screen').removeAttribute('src');
  $('#screenMsg').hidden = false; $('#screenMsg').textContent = 'Saving and closing…';
  await stopOwn(me);
  // One device at a time keeps memory use low.
  if (me.own) await waitFor(me, 'stopped', true).catch(() => {});
  $('#loginSkip').disabled = false;
  if (!$('#login').open) return;
  while (++q.i < q.names.length) { const d = now(q.names[q.i]); if (d && !d.accounts.length && (d.status === 'stopped' || d.status === 'running')) return openLogin(d, q); }
  $('#login').close();
  toast(`${q.done} of ${q.names.length} profiles signed in`);
}
$('#loginSkip').onclick = () => login?.queue && nextLogin(login);
function endLogin() {
  const me = login;
  login = null;
  $('#screen').removeAttribute('src'); $('#loginType').value = '';
  stopOwn(me);
}
$('#login').addEventListener('close', endLogin);
$('#loginClose').onclick = () => $('#login').close();
$('#login').addEventListener('cancel', e => { if (document.activeElement === $('#screen')) e.preventDefault(); });
$('#loginAgain').onclick = () => login && act('addAccount', { name: login.name });
$('#loginGmail').onclick = () => login && act('gmail', { name: login.name });
$('#loginWindow').onclick = async () => {
  const me = login, hidden = now(me.name)?.hidden;
  me.own = false;
  $('#login').close();
  if (!hidden) { act('addAccount', { name: me.name }); return; }
  toast('Reopening with a window…');
  const any = { name: me.name };
  try {
    await api.call('stop', any); await waitFor(me, 'stopped');
    await api.call('start', any);
    for (let i = 0; i < 100 && now(me.name)?.status !== 'running'; i++) { await sleep(1500); await refresh(); if (now(me.name)?.error) throw new Error(now(me.name).error); }
    await sleep(2000); await api.call('addAccount', any);
  } catch (e) { toast(e.message); }
};
const send = a => login && (login.touched = true) && $('#screen').src && api.call('input', { name: login.name, ...a }).catch(e => toast(e.message));
$('#keyBack').onclick = () => send({ type: 'key', key: 'Escape' });
$('#keyHome').onclick = () => send({ type: 'key', key: 'Home' });
const img = $('#screen');
let down;
const at = e => { const b = img.getBoundingClientRect(), k = Math.min(b.width / img.naturalWidth, b.height / img.naturalHeight);
  const clamp = (v, m) => Math.max(0, Math.min(m - 1, v));
  return { x: clamp((e.clientX - b.left - (b.width - img.naturalWidth * k) / 2) / k, img.naturalWidth), y: clamp((e.clientY - b.top - (b.height - img.naturalHeight * k) / 2) / k, img.naturalHeight) }; };
img.onpointerdown = e => { img.focus(); img.setPointerCapture(e.pointerId); down = at(e); e.preventDefault(); };
img.onpointerup = e => { if (!down) return; const p = at(e), far = Math.hypot(p.x - down.x, p.y - down.y) > 18; send(far ? { type: 'swipe', ...down, x2: p.x, y2: p.y } : { type: 'tap', ...p }); down = null; };
let wheelAt = 0;
img.addEventListener('wheel', e => { e.preventDefault(); if (Date.now() - wheelAt < 350) return; wheelAt = Date.now(); const p = at(e), dy = Math.sign(e.deltaY) * img.naturalHeight * .25, y2 = Math.max(1, Math.min(img.naturalHeight - 2, p.y - dy)); send({ type: 'swipe', x: p.x, y: p.y, x2: p.x, y2 }); }, { passive: false });
let typed = '', typeTimer;
const flush = () => { clearTimeout(typeTimer); if (typed) send({ type: 'text', text: typed }); typed = ''; };
img.onkeydown = e => {
  if (e.metaKey || e.ctrlKey) return;
  if (e.key.length === 1) { typed += e.key; clearTimeout(typeTimer); typeTimer = setTimeout(flush, 120); }
  else if (['Backspace', 'Enter', 'Tab', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Delete'].includes(e.key)) { flush(); send({ type: 'key', key: e.key }); }
  else return;
  e.preventDefault();
};
document.addEventListener('paste', e => { if (login && document.activeElement === img) { typed += e.clipboardData.getData('text').trim(); flush(); } });

loadInfo().catch(e => toast(e.message));
