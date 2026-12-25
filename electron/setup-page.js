// The desktop app's own page: it asks for the website's address, and shows when the website can't be reached.
// It has to work without internet, so the font comes with it.
const fs = require('fs');
const path = require('path');
const { escapeHtml } = require('./policy');

const FONT = path.join(__dirname, '..', 'public', 'fonts', 'bricolage-grotesque.woff2');

function fontFace() {
  try {
    const font = fs.readFileSync(FONT).toString('base64');
    return `@font-face { font-family: "Bricolage Grotesque"; src: url(data:font/woff2;base64,${font}) format("woff2"); font-weight: 200 800; font-stretch: 75% 100%; }`;
  } catch {
    return '';
  }
}

/** @param {{ url: string, problem?: string }} page */
function renderSetupPage({ url, problem }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>QuickPic Photobooth</title>
<style>
${fontFace()}
* { box-sizing: border-box; margin: 0; }
html { font-size: clamp(12px, 2.2vmin, 60px); }
body { min-height: 100vh; padding: 3rem; display: grid; place-items: center; background: #1a4be0; color: #fff; font-family: "Bricolage Grotesque", system-ui, sans-serif; }
form { width: min(38rem, 100%); display: grid; gap: 2rem; }
h1 { font-size: 7.5rem; font-weight: 800; font-stretch: 75%; line-height: 0.95; letter-spacing: -0.015em; }
p { font-size: 1.6rem; line-height: 1.35; font-weight: 500; }
p:empty { display: none; }
label { display: grid; gap: 0.75rem; font-size: 1.4rem; font-weight: 500; }
input, button { width: 100%; height: 5rem; border: 0; font: 600 1.6rem "Bricolage Grotesque", system-ui, sans-serif; color: #111; background: #fff; }
input { padding: 0 1.5rem; border-radius: 1rem; }
input:focus { outline: 0.3rem solid rgb(255 255 255 / 0.4); }
button { border-radius: 1.25rem; box-shadow: 0 0.4rem 0 #afc0f4; cursor: pointer; }
button:active { translate: 0 0.3rem; box-shadow: 0 0.1rem 0 #afc0f4; }
button:disabled { opacity: 0.5; }
#exit { position: fixed; left: 2rem; bottom: 2rem; width: auto; height: 3.75rem; padding: 0 1.5rem; overflow: hidden; border: 0.15rem solid; border-radius: 1rem; background: none; box-shadow: none; color: #fff; font-size: 1.3rem; touch-action: none; user-select: none; }
#exit:active { translate: none; }
#exit::before { content: ""; position: absolute; inset: 0; background: rgb(255 255 255 / 0.3); scale: 0 1; transform-origin: left; }
#exit.held::before { scale: 1 1; transition: scale 3s linear; }
</style>
</head>
<body>
<form>
  <h1>QuickPic</h1>
  <p role="alert">${problem ? escapeHtml(problem) : ''}</p>
  <label>Website address<input value="${escapeHtml(url)}" autocomplete="off" spellcheck="false" required></label>
  <button>Connect</button>
</form>
<button id="exit" type="button">Hold to exit</button>
<script>
const input = document.querySelector('input'), button = document.querySelector('button'), problem = document.querySelector('p');
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  button.disabled = true;
  if (await window.electronAPI?.saveAppUrl?.(input.value.trim())) return;
  button.disabled = false;
  problem.textContent = 'Use an address that starts with https://';
});
// Before a staff PIN is known, holding the button is the only way out of the locked screen, for example to set up the Wi-Fi.
const exit = document.querySelector('#exit');
let held;
exit.addEventListener('pointerdown', () => {
  exit.classList.add('held');
  held = setTimeout(() => window.electronAPI?.quitApp?.(), 3000);
});
for (const end of ['pointerup', 'pointerleave', 'pointercancel'])
  exit.addEventListener(end, () => {
    exit.classList.remove('held');
    clearTimeout(held);
  });
exit.addEventListener('contextmenu', (e) => e.preventDefault());
// A photobooth that lost its connection keeps trying, but not while someone types.
${problem ? "setInterval(() => input.value === input.defaultValue && window.electronAPI?.retryLoad?.(), 15000);" : ''}
</script>
</body>
</html>`;
}

module.exports = { renderSetupPage };
