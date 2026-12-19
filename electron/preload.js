const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  getCameraStatus: () => ipcRenderer.invoke('get-camera-status'),
  capturePhoto: () => ipcRenderer.invoke('capture-photo'),
  killPTPCamera: () => ipcRenderer.invoke('kill-ptp-camera'),
  getAppUrl: () => ipcRenderer.invoke('get-app-url'),
  saveAppUrl: (url) => ipcRenderer.invoke('save-app-url', url),
  resetAppUrl: () => ipcRenderer.invoke('reset-app-url'),
  retryLoad: () => ipcRenderer.invoke('retry-load'),
  toggleFullScreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  checkForUpdate: () => ipcRenderer.invoke('check-for-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  onUpdate: (cb) => {
    const handler = (_e, update) => cb(update);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  }
});
