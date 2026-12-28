import { startLanguage } from '/language.js';

const code = location.hash.slice(1).toUpperCase();
if (/^[A-Z0-9]{8}$/.test(code)) {
  const link = new URLSearchParams({ server: location.origin, code });
  document.getElementById('open').href = `simrelay://pair?${link}`;
  document.getElementById('code').textContent = `${code.slice(0, 4)}-${code.slice(4)}`;
} else {
  document.getElementById('steps').hidden = true;
  document.getElementById('manual').hidden = true;
  document.getElementById('missing').hidden = false;
}
startLanguage();
