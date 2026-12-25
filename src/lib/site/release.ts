// The newest installers. A release lists them itself, in the files the app updates from.
// `readInstaller` is pure: unit tests import it directly.
import { GITHUB } from './pages.ts';

export interface Installer {
  url: string;
  version: string;
  megabytes: number;
  /** YYYY-MM-DD */
  date: string;
}

/** For when a list can't be read. */
export const RELEASES = `${GITHUB}/releases/latest`;

export function readInstaller(list: string, ending: '.exe' | '.dmg'): Installer | null {
  const version = /^version: (\S+)$/m.exec(list)?.[1];
  const date = /^releaseDate: '?(\d{4}-\d\d-\d\d)/m.exec(list)?.[1];
  const file = [...list.matchAll(/- url: (\S+)\n(?: {4}.*\n)*? {4}size: (\d+)/g)].find(([, name]) => name.endsWith(ending));
  if (!version || !date || !file) return null;
  // The address of this very version keeps working after the next one is out.
  return { url: `${GITHUB}/releases/download/v${version}/${file[1]}`, version, megabytes: Math.round(Number(file[2]) / 1e6), date };
}

/** The Windows app that runs without installing. The lists leave it out, because it can't update itself. */
export const portableUrl = ({ version }: Installer) => `${GITHUB}/releases/download/v${version}/QuickPic-Photobooth-${version}-portable.exe`;

async function read(name: string): Promise<string> {
  try {
    const answer = await fetch(`${RELEASES}/download/${name}`, { next: { revalidate: 3600 } });
    return answer.ok ? await answer.text() : '';
  } catch {
    return '';
  }
}

export async function newestInstallers() {
  const [windows, mac] = await Promise.all([read('latest.yml'), read('latest-mac.yml')]);
  return { windows: readInstaller(windows, '.exe'), mac: readInstaller(mac, '.dmg') };
}
