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
  installUpdate?(): Promise<void>;
  onUpdate?(cb: (u: UpdateCheck) => void): () => void;
}

export function electron(): ElectronBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  const api = (window as unknown as { electronAPI?: ElectronBridge }).electronAPI;
  return api?.isElectron ? api : undefined;
}
