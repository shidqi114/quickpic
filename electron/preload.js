const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  saveAppUrl: (url) => ipcRenderer.invoke('save-app-url', url),
  retryLoad: () => ipcRenderer.invoke('retry-load'),
  openDoor: (name) => ipcRenderer.invoke('open-door', name),
  isSettingUp: () => ipcRenderer.invoke('setting-up'),
  pairHere: (again) => ipcRenderer.invoke('pair-here', again),
  setupDone: () => ipcRenderer.invoke('setup-done'),
  toggleFullScreen: () => ipcRenderer.invoke('toggle-fullscreen'),
  quitApp: () => ipcRenderer.invoke('quit-app'),
  checkForUpdate: () => ipcRenderer.invoke('check-for-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  restartHardwareService: () => ipcRenderer.invoke('restart-hardware-service'),
  isHardwareServiceBlocked: () => ipcRenderer.invoke('hardware-service-blocked'),
  onUpdate: (cb) => {
    const handler = (_e, update) => cb(update);
    ipcRenderer.on('update-status', handler);
    return () => ipcRenderer.removeListener('update-status', handler);
  }
});
