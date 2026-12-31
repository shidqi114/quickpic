// What the desktop app keeps on this computer: the website's address, and whether the photobox is still being set up.
// Needs no Electron: tests require it directly.
const fs = require('fs');
const path = require('path');

const FILE = 'quickpic-config.json';

function readConfig(folder) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(folder, FILE), 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

/** Changes some of it, and keeps the rest. False when nothing could be saved. */
function changeConfig(folder, change) {
  const file = path.join(folder, FILE);
  try {
    fs.mkdirSync(folder, { recursive: true });
    // Written beside it first: a power cut halfway leaves the old file.
    fs.writeFileSync(`${file}.new`, JSON.stringify({ ...readConfig(folder), ...change }, null, 2), 'utf8');
    fs.renameSync(`${file}.new`, file);
    return true;
  } catch (err) {
    console.error('[Electron] Error saving config:', err);
    return false;
  }
}

/**
 * Whether somebody is setting up this photobox. It starts with the first start after installing, which is known by
 * the browser's storage that isn't there yet, and ends once the photobox is paired and ready. Ask before the first
 * window opens. A photobox from before this question is not being set up.
 */
function isSettingUp(folder) {
  const { settingUp } = readConfig(folder);
  if (typeof settingUp === 'boolean') return settingUp;
  const first = !fs.existsSync(path.join(folder, 'Local Storage'));
  changeConfig(folder, { settingUp: first });
  return first;
}

module.exports = { readConfig, changeConfig, isSettingUp };
