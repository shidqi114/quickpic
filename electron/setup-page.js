// The desktop app's own page, for when the website doesn't come. It finds out why, says what to do in plain steps,
// and goes on by itself. It has to work without internet, so the font comes with it.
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

/** By what whyNot() in internet.js answers: what is wrong, what to do, and the door that helps (`open-door` in main.js). */
const WORDS = {
  en: {
    looking: 'Looking for the internet…',
    after: 'QuickPic goes on by itself after that.',
    exit: 'Hold to exit',
    hold: (label) => `Hold: ${label}`,
    address: 'Website address',
    another: 'Another address',
    connect: 'Connect',
    badAddress: 'Use an address that starts with https://',
    offline: {
      title: 'No internet',
      steps: ['Connect this computer to the Wi-Fi, or plug in a network cable.', 'Is the router on? Switch it off and on, and wait two minutes.', 'No Wi-Fi here? Use your phone’s hotspot.'],
      door: ['wifi', 'Open Wi-Fi settings'],
    },
    signin: {
      title: 'This Wi-Fi wants you to sign in',
      steps: ['Open the sign-in page.', 'Fill in what it asks for, such as a code or a phone number.'],
      door: ['signin', 'Open the sign-in page'],
    },
    clock: {
      title: 'This computer’s date is wrong',
      steps: ['Open the date and time settings.', 'Switch on “Set time automatically”.'],
      door: ['clock', 'Open date and time'],
    },
    site: {
      title: 'QuickPic doesn’t answer',
      steps: ['Wait a few minutes.', 'Then try your phone’s hotspot. If that works, this network blocks QuickPic.'],
      door: ['wifi', 'Open Wi-Fi settings'],
    },
  },
  id: {
    looking: 'Mencari koneksi internet…',
    after: 'Setelah itu QuickPic lanjut sendiri.',
    exit: 'Tahan untuk keluar',
    hold: (label) => `Tahan: ${label}`,
    address: 'Alamat situs',
    another: 'Alamat lain',
    connect: 'Hubungkan',
    badAddress: 'Pakai alamat yang diawali https://',
    offline: {
      title: 'Tidak ada internet',
      steps: ['Hubungkan komputer ini ke Wi-Fi, atau pasang kabel jaringan.', 'Apakah router menyala? Matikan, nyalakan lagi, lalu tunggu dua menit.', 'Tidak ada Wi-Fi? Pakai hotspot ponsel.'],
      door: ['wifi', 'Buka pengaturan Wi-Fi'],
    },
    signin: {
      title: 'Wi-Fi ini meminta login',
      steps: ['Buka halaman login.', 'Isi yang diminta, misalnya kode atau nomor telepon.'],
      door: ['signin', 'Buka halaman login'],
    },
    clock: {
      title: 'Tanggal komputer ini salah',
      steps: ['Buka pengaturan tanggal dan waktu.', 'Nyalakan pengaturan waktu otomatis.'],
      door: ['clock', 'Buka tanggal dan waktu'],
    },
    site: {
      title: 'QuickPic tidak menjawab',
      steps: ['Tunggu beberapa menit.', 'Lalu coba hotspot ponsel. Kalau berhasil, jaringan ini memblokir QuickPic.'],
      door: ['wifi', 'Buka pengaturan Wi-Fi'],
    },
  },
};
const REASONS = ['offline', 'signin', 'clock', 'site'];

/**
 * @param {{ url: string, language?: string, locked?: boolean, address?: boolean }} page
 * `language` is the computer's. On a `locked` screen the buttons have to be held, so that no guest gets behind it.
 * `address` asks for another website instead of looking for the internet.
 */
function renderSetupPage({ url, language = 'en', locked = false, address = false }) {
  const lang = /^(id|in)\b/i.test(language) ? 'id' : 'en';
  const words = WORDS[lang];
  const label = (text) => escapeHtml(locked ? words.hold(text) : text);
  const reason = (name) => {
    const { title, steps, door } = words[name];
    return `<section data-reason="${name}" hidden>
  <h1>${escapeHtml(title)}</h1>
  <ol>${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
  <button type="button" data-door="${door[0]}">${label(door[1])}</button>
  <p>${escapeHtml(words.after)}</p>
</section>`;
  };
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<title>QuickPic Photobooth</title>
<style>
${fontFace()}
* { box-sizing: border-box; margin: 0; }
[hidden] { display: none !important; }
html { font-size: clamp(12px, 2.2vmin, 60px); }
body { min-height: 100vh; padding: 3rem 3rem 8rem; display: grid; place-items: center; background: #1a4be0; color: #fff; font-family: "Bricolage Grotesque", system-ui, sans-serif; }
main { width: min(46rem, 100%); }
section, form { display: grid; gap: 2rem; }
h1 { font-size: 5.5rem; font-weight: 800; font-stretch: 75%; line-height: 0.95; letter-spacing: -0.015em; }
p, li, label { font-size: 1.7rem; line-height: 1.35; font-weight: 500; }
ol { padding-left: 2.4rem; display: grid; gap: 0.9rem; }
label { display: grid; gap: 0.75rem; }
input, button { height: 5rem; border: 0; font: 600 1.6rem "Bricolage Grotesque", system-ui, sans-serif; color: #111; background: #fff; }
input { width: 100%; padding: 0 1.5rem; border-radius: 1rem; }
input:focus { outline: 0.3rem solid rgb(255 255 255 / 0.4); }
button { position: relative; overflow: hidden; justify-self: start; padding: 0 2.5rem; border-radius: 1.25rem; box-shadow: 0 0.4rem 0 #afc0f4; cursor: pointer; touch-action: none; user-select: none; }
button:active { translate: 0 0.3rem; box-shadow: 0 0.1rem 0 #afc0f4; }
button:disabled { opacity: 0.5; }
button::before { content: ""; position: absolute; inset: 0; background: rgb(0 0 0 / 0.18); scale: 0 1; transform-origin: left; }
button.held::before { scale: 1 1; transition: scale 3s linear; }
.corner { position: fixed; bottom: 2rem; height: 3.75rem; padding: 0 1.5rem; border: 0.15rem solid; border-radius: 1rem; background: none; box-shadow: none; color: #fff; font-size: 1.3rem; }
.corner:active { translate: none; box-shadow: none; }
.corner::before { background: rgb(255 255 255 / 0.3); }
#exit { left: 2rem; }
#another { right: 2rem; }
</style>
</head>
<body>
<main role="alert">
<p id="looking"${address ? ' hidden' : ''}>${escapeHtml(words.looking)}</p>
${REASONS.map(reason).join('\n')}
<form${address ? '' : ' hidden'}>
  <h1>QuickPic</h1>
  <p id="bad" hidden>${escapeHtml(words.badAddress)}</p>
  <label>${escapeHtml(words.address)}<input value="${escapeHtml(url)}" autocomplete="off" spellcheck="false" required></label>
  <button>${escapeHtml(words.connect)}</button>
</form>
</main>
<button id="exit" class="corner" type="button">${escapeHtml(words.exit)}</button>
<button id="another" class="corner" type="button"${address ? ' hidden' : ''}>${label(words.another)}</button>
<script>
const app = window.electronAPI, find = (what) => document.querySelector(what);
let typing = ${address};
/** A tap does nothing, so that no guest leaves the photobooth. */
function hold(button, run) {
  let held;
  button.addEventListener('pointerdown', () => {
    button.classList.add('held');
    held = setTimeout(run, 3000);
  });
  for (const end of ['pointerup', 'pointerleave', 'pointercancel'])
    button.addEventListener(end, () => {
      button.classList.remove('held');
      clearTimeout(held);
    });
  button.addEventListener('contextmenu', (e) => e.preventDefault());
}
const press = (button, run) => (${locked} ? hold(button, run) : button.addEventListener('click', run));
hold(find('#exit'), () => app?.quitApp?.());
for (const button of document.querySelectorAll('[data-door]')) press(button, () => app?.openDoor?.(button.dataset.door));
press(find('#another'), () => {
  typing = true;
  for (const part of document.querySelectorAll('#looking, section, #another')) part.hidden = true;
  form.hidden = false;
});
const form = find('form');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = form.querySelector('button');
  button.disabled = true;
  if (await app?.saveAppUrl?.(form.querySelector('input').value.trim())) return;
  button.disabled = false;
  find('#bad').hidden = false;
});
/** The app loads the photobooth as soon as the website answers. Until then this shows what is in the way. */
async function look() {
  if (typing) return;
  const why = await app?.retryLoad?.();
  if (why && !typing) {
    find('#looking').hidden = true;
    for (const section of document.querySelectorAll('[data-reason]')) section.hidden = section.dataset.reason !== why;
  }
  setTimeout(look, 5000);
}
look();
</script>
</body>
</html>`;
}

module.exports = { renderSetupPage };
