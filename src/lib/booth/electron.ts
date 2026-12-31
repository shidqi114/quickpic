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
  // Older versions of the app don't have the rest.
  /** Restart the local hardware service (camera + printer bridge). */
  restartHardwareService?(): Promise<boolean>;
  /** The computer doesn't let the hardware service run: an antivirus program may have taken it away. */
  isHardwareServiceBlocked?(): Promise<boolean>;
  /** Somebody is setting up this photobox: it was just installed, and the screen isn't locked yet. */
  isSettingUp?(): Promise<boolean>;
  /** Gets a pairing code through this computer's browser, while it is being set up. Null when it isn't. */
  pairHere?(again?: boolean): Promise<string | null>;
  /** The photobox is ready for guests. This locks the screen. */
  setupDone?(): Promise<void>;
  /** Opens the computer's own settings in front of the app. False when it has none by that name. */
  openDoor?(name: Door): Promise<boolean>;
}

/** What helps with a problem that the app can't fix itself (electron/main.js). */
export type Door = 'signin' | 'wifi' | 'clock' | 'camera' | 'printers' | 'driver';

export function electron(): ElectronBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const api = (window as unknown as { electronAPI?: ElectronBridge }).electronAPI;
  return api?.isElectron ? api : undefined;
}

/** An update installs (and restarts the app) only between sessions: on the welcome screen with no staff screen open. */
export function canInstallUpdate(update: UpdateCheck | null, step: string, staffOpen: boolean): boolean {
  return update?.status === 'ready' && step === 'WELCOME' && !staffOpen;
}
