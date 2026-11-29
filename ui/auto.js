// Automations page: list, step editor, run picker and live progress.
let STEPS, autos = [], editAuto, steps = [], runAuto, runPick = new Set(), adding = false, liveKey = '', seenRun;
const af = $('#autoForm'), rf = $('#runForm');
const RESULT = { waiting: 'Waiting', running: 'Running', passed: 'Passed', failed: 'Failed', skipped: 'Skipped', stopped: 'Stopped' };
const count = (items, s) => items.filter(i => i.status === s).length;
const summary = r => ['passed', 'failed', 'skipped', 'stopped'].filter(s => count(r.items, s)).map(s => `${count(r.items, s)} ${s}`).join(', ');

async function loadAutos() {
  try {
    STEPS ||= await api.call('autoSteps');
    autos = await api.call('autos');
    $('#nAuto').textContent = autos.length || '';
    const runs = await api.call('autoHistory');
    $('#autos').replaceChildren(...autos.map(a => el('div', { className: 'rowitem' }, el('b', { className: 'wideb', textContent: a.name }),
      el('span', { textContent: `${a.steps.length} steps, ${a.profiles.length ? `${a.profiles.length} profiles` : 'no profiles chosen yet'}` }),
      el('button', { className: 'quiet', textContent: 'Delete', onclick: async () => { if (confirm(`Delete "${a.name}"?`)) { await act('autoRemove', { id: a.id }); loadAutos(); } } }),
      el('button', { className: 'quiet', textContent: 'Duplicate', onclick: async () => { await act('autoSave', { ...a, id: '', name: (a.name + ' copy').slice(0, 60) }); loadAutos(); } }),
      el('button', { textContent: 'Edit', onclick: () => openAuto(a) }), el('button', { className: 'primary', textContent: 'Run', onclick: () => openRun(a) }))));
    if (!autos.length) $('#autos').replaceChildren(el('p', { className: 'lead', textContent: 'No automations. Make one to test your app on many profiles.' }));
    $('#histTitle').hidden = !runs.length;
    $('#hist').replaceChildren(...runs.map(r => el('details', {}, el('summary', { className: 'rowitem' }, el('b', { className: 'wideb', textContent: r.name }), el('span', { textContent: `${new Date(r.started).toLocaleString()}, ${summary(r) || 'nothing ran'}` }),
      el('button', { className: 'quiet', textContent: 'Screenshots', disabled: !r.shots, onclick: e => { e.preventDefault(); act('autoShots', { id: r.id }); } }),
      el('button', { className: 'quiet', textContent: 'Export CSV', onclick: e => { e.preventDefault(); act('autoExport', { id: r.id }); } })), ...r.items.map(i => resultRow(i, r)), logView(r))));
  } catch (e) { toast(e.message); }
}
const logView = r => el('details', {}, el('summary', { textContent: 'Log' }), el('pre', { textContent: r.log.map(l => `${new Date(l.at).toLocaleTimeString()}  ${l.text}`).join('\n') || 'Empty' }));
function resultRow(i, r) {
  const secs = i.started ? Math.round(((i.ended || Date.now()) - i.started) / 1000) + ' s' : '';
  return el('div', { className: 'prow' }, art(i.thumb || 1), el('div', { className: 'who' }, i.title + (r.loops > 1 ? `, loop ${i.loop}` : ''), el('small', { textContent: i.step || i.message || '' })),
    el('span', { className: 'tag', textContent: secs }), el('span', { className: 'tag ' + i.status, textContent: RESULT[i.status] }),
    r.active && i.status === 'waiting' && el('button', { className: 'quiet', textContent: 'Remove', onclick: () => act('autoDrop', { key: i.key }).then(pollRun) }));
}

// ---------- Live run ----------
async function pollRun() {
  const r = await api.call('autoState').catch(() => null);
  if (!r || (!r.active && seenRun !== r.id && liveKey === '')) return false;
  if (r.active) seenRun = r.id;
  const key = JSON.stringify([r.id, r.active, r.paused, r.ask, r.items, r.log.length, r.active && Math.floor(Date.now() / 1000)]);
  if (key === liveKey) return r.active;
  const open = $('#live details')?.open, was = liveKey;
  liveKey = key;
  const done = r.items.filter(i => i.ended).length;
  const b = (textContent, fn, props = {}) => el('button', { textContent, onclick: () => fn().then(pollRun), ...props });
  const lv = logView(r); lv.open = !!open;
  $('#live').hidden = false;
  $('#live').replaceChildren(el('div', { className: 'livehead' }, el('h3', { textContent: r.name }),
      el('span', { className: 'tag', textContent: r.active ? `${done} of ${r.items.length} done${r.paused ? ', paused' : ''}` : `Finished: ${summary(r) || 'nothing ran'}` }),
      r.active && b('Add profiles', async () => openAdd()), r.active && b(r.paused ? 'Continue' : 'Pause', () => act('autoPause', { value: !r.paused })),
      r.active && b('Skip this one', () => act('autoSkip')), r.active && b(r.cancelled ? 'Stopping…' : 'Stop run', () => act('autoCancel'), { disabled: r.cancelled }),
      !r.active && el('button', { className: 'quiet', textContent: 'Hide', onclick: () => { $('#live').hidden = true; } })),
    r.active && el('div', { className: 'bar' }, el('i', { style: `width:${r.items.length ? done / r.items.length * 100 : 0}%` })),
    r.ask && el('div', { className: 'ask' }, el('span', { textContent: r.ask }), b('Continue', () => act('autoPause', { value: false }), { className: 'primary' })),
    ...r.items.map(i => resultRow(i, r)), lv);
  if (!r.active && was && JSON.parse(was)[1]) { loadAutos(); toast(`${r.name}: ${summary(r)}`); }
  return r.active;
}
loadAutos();
(async function loop() { const on = await pollRun().catch(() => false); setTimeout(loop, on ? 1000 : 3000); })();

// ---------- Picking profiles ----------
function openRun(a) {
  runAuto = a; adding = false;
  runPick = new Set(a.profiles);
  $('#runTitle').textContent = a.name;
  $('#runFields').hidden = false; $('#runGo').textContent = 'Run';
  rf.link.value = a.link; rf.sec.value = a.sec; rf.loops.value = a.loops; rf.skipSignedOut.checked = a.skipSignedOut;
  showPick();
}
function openAdd() { adding = true; runPick = new Set(); $('#runTitle').textContent = 'Add profiles to this run'; $('#runFields').hidden = true; $('#runGo').textContent = 'Add'; showPick(); }
async function showPick() {
  $('#runErr').hidden = true;
  await refresh();
  drawPick();
  $('#runDlg').showModal();
}
function drawPick() {
  for (const n of [...runPick]) if (!devices.some(d => d.name === n)) runPick.delete(n);
  const skip = !adding && rf.skipSignedOut.checked;
  $('#runList').replaceChildren(...devices.map(d => el('label', { className: 'prow' },
    el('input', { type: 'checkbox', checked: runPick.has(d.name), disabled: d.imageMissing, onchange: e => { e.target.checked ? runPick.add(d.name) : runPick.delete(d.name); label(); } }),
    art(d.thumb), el('div', { className: 'who' }, d.title, el('small', { textContent: d.imageMissing ? 'Android version not installed' : d.accounts.join(', ') || (d.play ? 'No Google account' : 'No Play Store') })),
    el('span', { className: 'tag ' + (d.accounts.length ? 'in' : 'out'), textContent: d.accounts.length ? 'Signed in' : skip ? 'Will be skipped' : 'Not signed in' }))));
  if (!devices.length) $('#runList').replaceChildren(el('p', { className: 'lead', textContent: 'Create a profile first.' }));
  label();
}
const label = () => { if (!adding) $('#runGo').textContent = runPick.size ? `Run on ${runPick.size} profile${runPick.size > 1 ? 's' : ''}` : 'Run'; };
const choose = fn => { runPick = new Set(devices.filter(d => !d.imageMissing && fn(d)).map(d => d.name)); drawPick(); };
$('#pickAll').onclick = () => choose(() => true);
$('#pickIn').onclick = () => choose(d => d.accounts.length);
$('#pickNone').onclick = () => choose(() => false);
$('#pickNew').onclick = () => { $('#runDlg').close(); openCreate(); };
rf.skipSignedOut.onchange = drawPick;
$('#runCancel').onclick = () => $('#runDlg').close();
rf.onsubmit = async e => {
  e.preventDefault();
  // Keep the order shown on screen.
  const names = devices.map(d => d.name).filter(n => runPick.has(n));
  try {
    if (!names.length) throw new Error('Choose at least one profile');
    if (adding) await api.call('autoAdd', { names });
    else {
      // A new link replaces an app id that was typed for the old one.
      const next = { ...runAuto, link: rf.link.value, sec: rf.sec.value, loops: rf.loops.value, skipSignedOut: rf.skipSignedOut.checked, profiles: names };
      if (next.link.trim() !== runAuto.link && /[?&]id=|\/apps\/testing\//.test(next.link)) next.pkg = '';
      const saved = await api.call('autoSave', next);
      await api.call('autoRun', { auto: saved, names });
      seenRun = 'any'; liveKey = '';
    }
    $('#runDlg').close();
    loadAutos(); pollRun(); $('.scroll').scrollTo(0, 0);
  } catch (er) { $('#runErr').textContent = er.message; $('#runErr').hidden = false; }
};

// ---------- Step editor ----------
async function openAuto(a) {
  STEPS ||= await api.call('autoSteps');
  editAuto = a;
  steps = a.steps.map(s => ({ ...s }));
  $('#autoTitle').textContent = a.id ? 'Edit automation' : 'New automation';
  for (const k of ['name', 'pkg', 'link', 'sec', 'gap', 'loops', 'retries']) af.elements[k].value = a[k];
  for (const k of ['skipSignedOut', 'close', 'stopOnFail']) af.elements[k].checked = a[k];
  const groups = [...new Set(Object.values(STEPS).map(s => s.group))];
  $('#addStep').replaceChildren(el('option', { value: '', textContent: 'Add step…' }), ...groups.map(g => el('optgroup', { label: g },
    ...Object.entries(STEPS).filter(([, s]) => s.group === g).map(([value, s]) => el('option', { value, textContent: s.label })))));
  $('#autoErr').hidden = true;
  drawSteps();
  $('#autoDlg').showModal();
}
function drawSteps() {
  let depth = 0;
  $('#steps').replaceChildren(...steps.map((s, i) => {
    const def = STEPS[s.type], out = s.type === 'else' || s.type === 'end';
    if (out) depth = Math.max(0, depth - 1);
    const at = Math.min(depth, 6);
    if (['if', 'else', 'repeat'].includes(s.type)) depth++;
    const row = el('div', { className: 'step' + (['if', 'else', 'repeat', 'end'].includes(s.type) ? ' flow' : '') }, el('b', { textContent: i + 1 }), el('strong', { textContent: def.label }),
      el('div', { className: 'flds' }, ...def.fields.filter(x => s.type !== 'if' || x.k !== 'value' || ['textShown', 'android'].includes(s.cond)).map(x => field(s, x))),
      el('div', { className: 'mv' }, mv('Up', i, -1), mv('Down', i, 1), el('button', { type: 'button', className: 'quiet', textContent: 'Remove', onclick: () => { steps.splice(i, 1); drawSteps(); } })));
    row.style.setProperty('--in', at);
    return row;
  }));
  if (!steps.length) $('#steps').replaceChildren(el('p', { className: 'hint', textContent: 'Add the first step with the menu above.' }));
}
const mv = (t, i, d) => el('button', { type: 'button', className: 'quiet', textContent: t, disabled: !steps[i + d], onclick: () => { [steps[i], steps[i + d]] = [steps[i + d], steps[i]]; drawSteps(); } });
function field(s, x) {
  let c;
  if (x.type === 'select') c = el('select', { onchange: e => { s[x.k] = e.target.value; drawSteps(); } }, ...x.options.map(([value, textContent]) => el('option', { value, textContent, selected: (s[x.k] ?? x.def) === value })));
  else if (x.type === 'apk') c = el('button', { type: 'button', textContent: s[x.k] ? s[x.k].split(/[\\/]/).pop() : 'Choose APK', onclick: async () => { const p = await act('autoApk'); if (p) { s[x.k] = p; drawSteps(); } } });
  else c = el('input', { type: x.type, value: s[x.k] ?? '', ...(x.type === 'number' ? { min: x.min, max: x.max } : { maxLength: 500 }), oninput: e => { s[x.k] = e.target.value; } });
  return el(x.type === 'apk' ? 'div' : 'label', {}, x.type === 'apk' ? '' : x.label, c);
}
$('#addStep').onchange = e => {
  const type = e.target.value;
  if (!type) return;
  const s = { type };
  for (const x of STEPS[type].fields) if (x.def != null) s[x.k] = x.def;
  steps.push(s);
  if (type === 'if' || type === 'repeat') steps.push({ type: 'end' });
  e.target.value = '';
  drawSteps();
  $('#steps').lastElementChild.scrollIntoView({ block: 'nearest' });
};
$('#autoCancel').onclick = () => $('#autoDlg').close();
$('#autoNew').onclick = () => openAuto({ id: '', name: '', link: '', pkg: '', sec: 30, gap: 3, loops: 1, retries: 0, skipSignedOut: true, close: true, stopOnFail: false, profiles: [], steps: [] });
af.onsubmit = async e => {
  e.preventDefault();
  const o = { ...editAuto, steps };
  for (const k of ['name', 'pkg', 'link', 'sec', 'gap', 'loops', 'retries']) o[k] = af.elements[k].value;
  for (const k of ['skipSignedOut', 'close', 'stopOnFail']) o[k] = af.elements[k].checked;
  try { await api.call('autoSave', o); $('#autoDlg').close(); loadAutos(); }
  catch (er) { $('#autoErr').textContent = er.message; $('#autoErr').hidden = false; }
};
