const { app, BrowserWindow, protocol, net, screen } = require('electron');
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');

const GAME = path.join(__dirname, 'game');
const cfgFile = path.join(app.getPath('userData'), 'config.json');
let cfg = { uncapped: false, fullscreen: true, signalServer: null };
try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile, 'utf8')) }; } catch {}
const save = () => { try { fs.mkdirSync(path.dirname(cfgFile), { recursive: true }); fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 2)); } catch {} };

// Default: one frame per monitor refresh (60/144/165/240 Hz...). Uncapped: no vsync at all.
if (cfg.uncapped) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); }
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns');

protocol.registerSchemesAsPrivileged([{ scheme: 'fbwg', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
if (!process.env.FBWG_MULTI && !app.requestSingleInstanceLock()) app.quit();

let win;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  protocol.handle('fbwg', (req) => {
    const file = path.normalize(path.join(GAME, decodeURIComponent(new URL(req.url).pathname)));
    if (file !== GAME && !file.startsWith(GAME + path.sep)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('missing', { status: 404 }));
  });
  const a = screen.getPrimaryDisplay().workAreaSize, w = Math.min(1600, Math.floor(a.width * 0.85)), h = Math.floor(w * 9 / 16);
  win = new BrowserWindow({
    width: w, height: h, useContentSize: true, fullscreen: cfg.fullscreen, backgroundColor: '#1c1710', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'), title: 'Fireboy and Watergirl',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, additionalArguments: ['--fbwg-cfg=' + encodeURIComponent(JSON.stringify(cfg))] }
  });
  win.removeMenu();
  const full = () => { const f = !win.isFullScreen(); win.setFullScreen(f); cfg.fullscreen = f; save(); };
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown' || i.isAutoRepeat) return;
    if (i.key === 'F11' || (i.key === 'Enter' && i.alt)) { e.preventDefault(); full(); }
    else if (i.key === 'F4' && !i.alt) { e.preventDefault(); cfg.uncapped = !cfg.uncapped; save(); if (process.env.PORTABLE_EXECUTABLE_FILE) app.relaunch({ execPath: process.env.PORTABLE_EXECUTABLE_FILE, args: [] }); else app.relaunch(); app.quit(); }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.on('close', () => { try { win.webContents.session.flushStorageData(); } catch {} });
  win.loadURL('fbwg://game/index.html');
});
app.on('window-all-closed', () => app.quit());
