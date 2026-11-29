const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const sdk = require('./lib/sdk'), avd = require('./lib/avd'), net = require('./lib/net'), geo = require('./lib/geo'), auto = require('./lib/auto');
const { powerSaveBlocker } = require('electron');
let awake;
const runner = auto.createRunner({ state: avd.state, start: n => avd.start(n), stop: avd.stop, shell: avd.shell, install: avd.installApk, screen: avd.screen }, {
  onActive: on => { if (on) awake = powerSaveBlocker.start('prevent-app-suspension'); else if (awake !== undefined) powerSaveBlocker.stop(awake); }
});

let win, job;
const accepted = () => path.join(app.getPath('userData'), 'license-accepted');

const calls = {
  state: () => avd.state(),
  info: async () => ({
    sdk: sdk.sdkRoot(), ready: sdk.toolsReady(), win: sdk.WIN, images: sdk.installedImages(),
    accel: await sdk.accelProblem(), cores: os.cpus().length, ram: Math.round(os.totalmem() / 2 ** 20)
  }),
  catalog: async () => ({ ...await sdk.catalog(), accepted: fs.existsSync(accepted()) }),
  async create(o) {
    const needs = !sdk.toolsReady() || !sdk.installedImages().some(i => i.id === o.image);
    if (needs) {
      if (job) throw new Error('Another download is already running');
      if (!fs.existsSync(accepted())) {
        if (!o.accept) throw new Error('Accept the Android SDK licence to download');
        fs.mkdirSync(path.dirname(accepted()), { recursive: true });
        fs.writeFileSync(accepted(), new Date().toISOString());
      }
      job = new AbortController();
      let last = 0;
      try {
        await sdk.ensure(o.image, (label, fraction) => {
          if (fraction !== null && Date.now() - last < 150) return;
          last = Date.now();
          if (!win.isDestroyed()) win.webContents.send('progress', { label, fraction });
        }, job.signal);
      } catch (e) {
        throw e.name === 'AbortError' ? new Error('Download paused. Create again to resume.') : e;
      } finally { job = null; }
    }
    avd.create(o);
  },
  async removeImage(o) {
    if (job) throw new Error('Wait for the download to finish');
    const using = (await avd.state()).filter(d => d.image === o.image);
    if (using.some(d => d.status !== 'stopped')) throw new Error('Stop the profiles that use it first');
    const n = using.length;
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Cancel', 'Delete'], defaultId: 0, cancelId: 0, message: `Delete ${o.title}?`,
      detail: (n ? `${using.map(d => d.title).join(', ')} cannot start until you download it again. Their apps and data are kept. ` : 'No profile uses it. ')
        + 'It is also removed from Android Studio if you use that.'
    });
    if (r.response === 1) sdk.removeImage(o.image);
  },
  cancel: () => job?.abort(),
  window: o => {
    if (o.do === 'min') win.minimize();
    if (o.do === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
    if (o.do === 'close') win.close();
  },
  identity: o => avd.suggest(o.cc),
  autoSteps: () => auto.STEPS,
  autos: () => auto.list(),
  autoSave: o => auto.save(o),
  autoRemove: o => auto.remove(o.id),
  autoRun: o => runner.start(o.auto, o.names.map(String)),
  autoState: () => runner.get(),
  autoPause: o => runner.pause(o.value),
  autoCancel: () => runner.cancel(),
  autoSkip: () => runner.skip(),
  autoAdd: o => runner.add(o.names.map(String)),
  autoDrop: o => runner.drop(o.key),
  autoHistory: () => auto.history(),
  async autoApk() {
    const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Android app', extensions: ['apk'] }] });
    return r.canceled ? '' : r.filePaths[0];
  },
  async autoShots(o) {
    const r = auto.history().find(x => x.id === o.id);
    if (!r || !fs.existsSync(r.dir)) throw new Error('This run has no screenshots');
    await shell.openPath(r.dir);
  },
  async autoExport(o) {
    const r = auto.history().find(x => x.id === o.id);
    if (!r) throw new Error('Run not found');
    const s = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `run-${r.id}.csv`) });
    if (!s.canceled) fs.writeFileSync(s.filePath, '\ufeff' + auto.csv(r));
    return !s.canceled;
  },
  countries: () => geo.countries(),
  proxies: () => net.list(),
  // Test new ones straight away, in the background.
  addProxies: o => { net.add(o.text); net.testAll().catch(() => {}); },
  removeProxy: o => net.remove(o.id),
  testProxies: () => net.testAll(),
  testProxy: async o => { await net.check(o.id); },
  shuffle: o => avd.shuffle(o.name),
  deviceIp: o => avd.deviceIp(o.name),
  addAccount: o => avd.addAccount(o.name),
  fillEmail: o => avd.fillEmail(o.name),
  setEmail: o => avd.setEmail(o.name, o.email),
  gmail: o => avd.openGmail(o.name),
  screen: async o => 'data:image/png;base64,' + (await avd.screen(o.name)).toString('base64'),
  input: o => avd.input(o.name, o),
  pin: o => avd.pin(o.name, o.value),
  stopAll: () => avd.stopAll(),
  async shot(o) {
    const png = await avd.screen(o.name);
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('pictures'), `${o.name}-${Date.now()}.png`) });
    if (r.canceled) return false;
    fs.writeFileSync(r.filePath, png);
    return true;
  },
  edit: o => avd.edit(o),
  start: o => avd.start(o.name, o),
  stop: o => avd.stop(o.name),
  play: o => avd.openPlay(o.name),
  async remove(o) {
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Cancel', 'Delete'], defaultId: 0, cancelId: 0,
      message: `Delete ${o.title}?`, detail: 'Its apps, accounts and files are removed for good.'
    });
    if (r.response === 1) await avd.remove(o.name);
  },
  async wipe(o) {
    const r = await dialog.showMessageBox(win, {
      type: 'warning', buttons: ['Cancel', 'Reset and start'], defaultId: 0, cancelId: 0,
      message: `Reset ${o.title}?`, detail: 'Everything inside it is erased, then it starts fresh.'
    });
    if (r.response === 1) await avd.start(o.name, { wipe: true });
  },
  async apk(o) {
    const r = await dialog.showOpenDialog(win, { filters: [{ name: 'Android app', extensions: ['apk'] }] });
    if (r.canceled) return false;
    await avd.installApk(o.name, r.filePaths[0]);
    return true;
  }
};

ipcMain.handle('call', async (_, name, arg) => {
  try {
    if (!Object.hasOwn(calls, name)) throw new Error('Unknown action');
    return { value: await calls[name](arg || {}) };
  } catch (e) { return { error: e.message }; }
});

if (!app.requestSingleInstanceLock()) app.exit();
app.on('second-instance', () => { if (win) { win.restore(); win.focus(); } });
function open() {
  win = new BrowserWindow({
    width: 1160, height: 780, minWidth: 720, minHeight: 480, title: 'Solo Play', autoHideMenuBar: true,
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 20, y: 19 } } : { frame: false }),
    backgroundColor: '#131313', webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
}
app.whenReady().then(() => { net.init(app.getPath('userData')); auto.init(app.getPath('userData')); open(); });
// A simulator started without a window has no other way to be closed.
let leaving;
app.on('before-quit', e => {
  if (leaving) return;
  e.preventDefault();
  leaving = true;
  runner.cancel();
  Promise.race([Promise.resolve(runner.wait()).then(() => avd.stopAll(true)), new Promise(r => setTimeout(r, 20000))]).catch(() => {}).then(() => app.quit());
});
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) open(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
