'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (fn) => {
  const listener = (_e, payload) => fn(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('skynet', {
  // main -> renderer
  onTelemetry: on('skynet:telemetry'),
  onPanels: on('skynet:panels'),
  onReboot: on('skynet:reboot'),
  onAlert: on('skynet:alert'),
  onMuted: on('skynet:set-muted'),
  onShown: on('skynet:shown'),
  onDisplayChanged: on('skynet:display-changed'),

  // renderer -> main
  setInteractive: (v) => ipcRenderer.send('skynet:interactive', v),
  setMuted: (v) => ipcRenderer.send('skynet:set-muted', v),
  setAlwaysOnTop: (v) => ipcRenderer.send('skynet:set-always-on-top', v),
  hide: () => ipcRenderer.send('skynet:hide'),
  quit: () => ipcRenderer.send('skynet:quit'),
  info: () => ipcRenderer.invoke('skynet:static'),
});
