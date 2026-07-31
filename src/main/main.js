'use strict';

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, globalShortcut, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const { Telemetry } = require('./telemetry');
const { TRAY_ICON_PNG } = require('./tray-icon');

// A transparent full-desktop overlay: the widgets float on the wallpaper and
// every pixel that is not a widget stays click-through, so the desktop below
// keeps working normally.
let win = null;
let tray = null;
let telemetry = null;
let interactive = false;
let quitting = false;

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULT_SETTINGS = { alwaysOnTop: false, muted: false, visible: true, display: 0 };
let settings = { ...DEFAULT_SETTINGS };

function loadSettings() {
  try {
    settings = { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) };
  } catch (_) {
    settings = { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2));
  } catch (_) { /* read-only profile: settings just stay in memory */ }
}

function targetDisplay() {
  const displays = screen.getAllDisplays();
  return displays[Math.min(settings.display, displays.length - 1)] || screen.getPrimaryDisplay();
}

function createWindow() {
  const { workArea } = targetDisplay();

  win = new BrowserWindow({
    x: workArea.x,
    y: workArea.y,
    width: workArea.width,
    height: workArea.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    show: false,
    title: 'SKYNET',
    icon: nativeImage.createFromDataURL(TRAY_ICON_PNG),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      devTools: !app.isPackaged,
    },
  });

  win.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  win.once('ready-to-show', () => {
    if (settings.visible) win.showInactive();
  });

  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      setVisible(false);
    }
  });

  // External links never hijack the overlay.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

function repositionToDisplay() {
  if (!win) return;
  const { workArea } = targetDisplay();
  win.setBounds(workArea);
  win.webContents.send('skynet:display-changed');
}

function setVisible(v) {
  if (!win) return;
  settings.visible = v;
  saveSettings();
  if (v) {
    win.showInactive();
    win.webContents.send('skynet:shown');
  } else {
    win.hide();
  }
  buildTrayMenu();
}

function setAlwaysOnTop(v) {
  if (!win) return;
  settings.alwaysOnTop = v;
  saveSettings();
  win.setAlwaysOnTop(v, 'screen-saver');
  buildTrayMenu();
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function buildTrayMenu() {
  if (!tray) return;
  const displays = screen.getAllDisplays();
  const menu = Menu.buildFromTemplate([
    { label: `S.K.Y.N.E.T  v${app.getVersion()}`, enabled: false },
    { type: 'separator' },
    {
      label: settings.visible ? 'Hide HUD   (Ctrl+Alt+S)' : 'Show HUD   (Ctrl+Alt+S)',
      click: () => setVisible(!settings.visible),
    },
    {
      label: 'Always on top',
      type: 'checkbox',
      checked: settings.alwaysOnTop,
      click: (item) => setAlwaysOnTop(item.checked),
    },
    {
      label: 'Audio',
      type: 'checkbox',
      checked: !settings.muted,
      click: (item) => {
        settings.muted = !item.checked;
        saveSettings();
        send('skynet:set-muted', settings.muted);
      },
    },
    { type: 'separator' },
    {
      label: 'Panels',
      submenu: [
        { label: 'Show all', click: () => send('skynet:panels', 'all') },
        { label: 'Hide all', click: () => send('skynet:panels', 'none') },
        { type: 'separator' },
        { label: 'Reset layout', click: () => send('skynet:panels', 'reset') },
      ],
    },
    { label: 'Replay boot sequence', click: () => send('skynet:reboot') },
    { label: 'Trigger red alert', click: () => send('skynet:alert') },
    ...(displays.length > 1
      ? [
        { type: 'separator' },
        {
          label: 'Display',
          submenu: displays.map((d, i) => ({
            label: `Display ${i + 1}  (${d.size.width}x${d.size.height})`,
            type: 'radio',
            checked: settings.display === i,
            click: () => { settings.display = i; saveSettings(); repositionToDisplay(); },
          })),
        },
      ]
      : []),
    { type: 'separator' },
    { label: 'Terminate', click: () => { quitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

function createTray() {
  tray = new Tray(nativeImage.createFromDataURL(TRAY_ICON_PNG).resize({ width: 16, height: 16 }));
  tray.setToolTip('S.K.Y.N.E.T — Cyberdyne Systems');
  tray.on('click', () => setVisible(!settings.visible));
  buildTrayMenu();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => setVisible(true));

  app.whenReady().then(() => {
    loadSettings();
    createWindow();
    createTray();

    telemetry = new Telemetry();
    telemetry.on('data', (state) => send('skynet:telemetry', state));
    telemetry.start();

    globalShortcut.register('Control+Alt+S', () => setVisible(!settings.visible));

    screen.on('display-metrics-changed', repositionToDisplay);
    screen.on('display-removed', repositionToDisplay);
    screen.on('display-added', () => { buildTrayMenu(); repositionToDisplay(); });
  });
}

app.on('window-all-closed', (e) => e.preventDefault()); // tray app: keep running
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (telemetry) telemetry.stop();
});

// ------------------------------------------------------------------- ipc

// The renderer reports whether the cursor is over a widget; everything else on
// the overlay must fall through to whatever is underneath.
ipcMain.on('skynet:interactive', (_e, value) => {
  if (!win || win.isDestroyed() || value === interactive) return;
  interactive = value;
  win.setIgnoreMouseEvents(!value, { forward: true });
});

ipcMain.handle('skynet:static', () => ({
  ...(telemetry ? telemetry.static : {}),
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  settings,
}));

ipcMain.on('skynet:set-muted', (_e, value) => {
  settings.muted = !!value;
  saveSettings();
  buildTrayMenu();
});

ipcMain.on('skynet:set-always-on-top', (_e, value) => setAlwaysOnTop(!!value));
ipcMain.on('skynet:hide', () => setVisible(false));
ipcMain.on('skynet:quit', () => { quitting = true; app.quit(); });
