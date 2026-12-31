/** The desktop shell's bridge (electron/preload.js). Undefined in a plain browser. */
export interface UpdateCheck {
  status: 'none' | 'available' | 'downloading' | 'ready' | 'error';
  version?: string;
  progress?: number;
  message?: string;
}

export interface ElectronBridge {
  isElectron: true;
  platform: string;
  getAppVersion(): Promise<string>;
  toggleFullScreen(): Promise<boolean>;
  quitApp(): Promise<void>;
  checkForUpdate(): Promise<UpdateCheck>;
  installUpdate?(): Promise<boolean>;
  onUpdate?(cb: (u: UpdateCheck) => void): () => void;
  /** Restart the local hardware service (camera + printer bridge). Older shells may not have it. */
  restartHardwareService?(): Promise<boolean>;
}

export function electron(): ElectronBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const api = (window as unknown as { electronAPI?: ElectronBridge }).electronAPI;
  return api?.isElectron ? api : undefined;
}

/** An update installs (and restarts the app) only between sessions: on the welcome screen with no staff screen open. */
export function canInstallUpdate(update: UpdateCheck | null, step: string, staffOpen: boolean): boolean {
  return update?.status === 'ready' && step === 'WELCOME' && !staffOpen;
}
