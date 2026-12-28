import { ago, moment, startLanguage, t, waitingText } from '/language.js';
import { readable } from '/number.js';
import { phoneField } from '/phone-field.js';

const $ = (id) => document.getElementById(id);
const TABS = ['messages', 'api', 'settings'];
const STATUS = {
  queued: { label: 'Waiting', icon: 'M10 2.500a7.500 7.500 0 1 0 0 15a7.500 7.500 0 1 0 0-15M10 6v4.300l2.700 1.700' },
  sending: { label: 'Sending', icon: 'M10 16V4.500M5 9.500l5-5 5 5' },
  sent: { label: 'Sent', icon: 'M4 10.500l4 4 8-9' },
  delivered: { label: 'Delivered', icon: 'M1.500 10.500l4 4 7.500-8.500M9.500 14l.500.500 7.500-8.500' },
  failed: { label: 'Failed', icon: 'M5.500 5.500l9 9M14.500 5.500l-9 9' },
};

const SLIDE = 550; // As long as the animation in style.css.
const PAGE = 20; // How many messages each scroll to the end adds.

let state = null;
let newToken = null;
let pairing = null; // { until, before } while the QR code is on screen
let timer = null;
let show = PAGE;
let turn = 0;

class Unauthorized extends Error {}
class MustChoosePassword extends Error {}

async function api(path, body) {
  let res;
  try {
    res = await fetch(path, body === undefined ? {} : {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('The server is not answering. Check your connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/dash/login' && path !== '/dash/password') throw new Unauthorized();
  if (data.choosePassword) throw new MustChoosePassword();
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong on the server.');
  return data;
}

const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
function setNote(el, text, kind = '') {
  el.className = `note ${kind}`;
  el.textContent = t(text);
  el.hidden = false;
}

function confirmAction(title, text, yes) {
  $('confirm-title').textContent = t(title);
  $('confirm-text').textContent = t(text);
  $('confirm-yes').textContent = t(yes);
  const dialog = $('confirm');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
  });
}

/** Runs an action with its button disabled, and sends the person to sign in if the session has ended. */
async function run(button, action, onError) {
  button.disabled = true;
  try {
    await action();
  } catch (error) {
    if (error instanceof Unauthorized) showSignIn();
    else if (error instanceof MustChoosePassword) showChoosePassword();
    else onError ? onError(error.message) : showOffline(error.message);
  } finally {
    button.disabled = false;
  }
}

// Drawing

function renderSim() {
  const { phone, usage, limits, queued, heldBy } = state;
  const name = phone?.name;
  $('compose').hidden = !phone || Boolean(pairing);
  $('pairing').hidden = !pairing;
  $('pairing-close').hidden = !phone;

  // The limit is a day's worth, so the sky shows the day: blue while there is room, and sunset when it is used up.
  const left = Math.max(0, limits.perDay - usage.day);
  const used = phone ? 1 - left / limits.perDay : 0;
  $('app').style.setProperty('--dusk', Math.max(0, (used - .5) * 2).toFixed(3));
  $('sim').classList.toggle('grey', Boolean(phone?.seenAt && !phone.online));
  $('left').hidden = !phone || Boolean(pairing);
  setText($('left'), t('{left} of {limit} left', { left, limit: limits.perDay }));
  $('left').title = t('{used} of {limit} sent in the last 24 hours.', { used: usage.day, limit: limits.perDay });

  if (!phone) say('', 'No phone');
  else if (!phone.seenAt) say('warn', 'Almost there. Allow SMS in the app on {name}.', { name });
  else if (!phone.online) say('warn', '{name} is offline, last seen {when}. Messages wait for it.', { name, when: ago(phone.seenAt) });
  else if (heldBy === 'day') say('warn', 'Daily limit reached. The rest go out as room frees up.');
  else if (heldBy) say('on', 'Pausing for a moment, to stay within {limit} a minute.', { limit: limits.perMinute });
  else say('on', queued ? '{name} is sending' : '{name} is ready', { name });
}
/** The line at the top of the SIM. Its dot is green when all is well, and orange when something needs attention. */
function say(dot, text, values) {
  $('dot').className = `dot ${dot}`;
  setText($('status'), t(text, values));
}

function icon(shape) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', shape);
  svg.append(path);
  return svg;
}

let drawnMessages = '';
const seen = new Map(); // When each message first appeared, so that a new one slides out of the SIM once.
function renderMessages() {
  const waiting = state.queued > 0 && (!state.phone?.online || state.heldBy);
  $('waiting').hidden = !waiting;
  if (waiting) setText($('waiting').firstElementChild, waitingText(state.queued));
  $('empty').hidden = state.messages.length > 0;
  $('slip').hidden = !state.phone && state.messages.length === 0;
  const full = state.messages.length >= state.maxShown;
  $('more').hidden = !state.more || full;
  $('all-shown').hidden = !state.more || !full;
  setText($('all-shown'), t('Only the latest {n} messages are shown.', { n: state.maxShown }));

  const rows = state.messages.map((m) => ({ ...m, when: moment(m.createdAt) }));
  const key = JSON.stringify(rows);
  if (key === drawnMessages) return;
  drawnMessages = key;
  const firstEarlier = rows.find((m) => !m.when.today);
  const now = Date.now();
  const known = rows.findIndex((m) => seen.has(m.id)); // Anything above this one is new. Below it, older messages were loaded.
  rows.forEach((m, index) => { if (!seen.has(m.id)) seen.set(m.id, index < known ? now : 0); });
  phone.learn(rows.map((m) => m.to));
  const focused = document.activeElement?.closest('#list li')?.dataset.id;
  $('list').replaceChildren(...rows.flatMap((m) => {
    const label = t(STATUS[m.status].label);
    const tile = make('span', `tile ${m.status}`);
    tile.append(icon(STATUS[m.status].icon));
    tile.title = label;
    const number = make('button', 'number', readable(m.to));
    number.dir = 'ltr';
    number.title = t('Write to this number');
    const main = make('span', 'main', number, make('span', 'text', m.text));
    main.lastChild.dir = 'auto';
    if (m.error) main.append(make('span', 'reason', t(m.error)));
    // The ticks say it all once a message has gone out. Anything else is also said in words.
    const quiet = m.status === 'sent' || m.status === 'delivered';
    const row = make('li', m.when.today ? 'message cell' : 'message', tile, main,
      make('span', 'side-note', make('strong', quiet ? 'unseen' : m.status, label), make('span', 'time', m.when.text)));
    row.dataset.id = m.id;
    const age = now - seen.get(m.id);
    if (age < SLIDE) {
      row.classList.add('fresh');
      row.style.animationDelay = `-${age}ms`; // Drawing the list again must not start it over.
    }
    return m === firstEarlier ? [make('li', 'earlier', t('Earlier')), row] : [row];
  }));
  if (focused) document.querySelector(`#list li[data-id="${focused}"] .number`)?.focus({ preventScroll: true });
}
function make(tag, className, ...content) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...content);
  return el;
}

function exampleCode(token) {
  return `curl -X POST ${location.origin}/api/send \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '{"to": "+9647701234567", "text": "Happy birthday!"}'`;
}
function promptText() {
  return `Add SMS sending to my project with my own SMS gateway.

To send a message, make this request from the server side only:
POST ${location.origin}/api/send
Authorization: Bearer <token>
Content-Type: application/json
{"to": "+9647701234567", "text": "The message"}

- "to" is one phone number in international format.
- Success is HTTP 202 with {"id": "...", "status": "queued"}. The message then goes out through my phone.
- Errors return {"error": "..."}: 400 for a bad number or text, 401 for a wrong token, 429 when the queue is full.
- If a request times out, do not resend it blindly, because the message may already be queued.
- Read the token from an environment variable called SIMRELAY_TOKEN. Never put it in code or in anything a browser loads. I will set it myself.

First look at how my project is built, then add one small function for sending and show me where you would call it.`;
}
function renderApi() {
  const has = Boolean(state.apiTokenHint);
  $('token-none').hidden = has;
  $('token-new').hidden = !newToken;
  $('token-example').hidden = !has;
  $('token-replace').hidden = !has || Boolean(newToken);
  setText($('token-value'), newToken ?? '');
  setText($('token-hint'), state.apiTokenHint ?? '');
  setText($('example'), exampleCode(newToken ?? 'YOUR_TOKEN'));
}

function renderSettings() {
  const form = $('limits');
  for (const name of ['perMinute', 'perDay']) {
    const input = form.elements[name];
    input.max = name === 'perMinute' ? state.limits.maxPerMinute : state.limits.maxPerDay;
    if (!form.dataset.edited) input.value = state.limits[name];
  }
  $('phone-settings').hidden = !state.phone;
  if (state.phone) setText($('phone-line'), t('Messages go out through {name}.', { name: state.phone.name }));
}

let openingPairing = false;
function render() {
  if (pairing) {
    if (state.phone && state.phone.pairedAt !== pairing.before) closePairing();
    else if (Date.now() > pairing.until) openPairing().catch(closePairing);
  } else if (!state.phone && !openingPairing) {
    // Without a phone there is one thing to do, so its code is already there.
    openingPairing = true;
    openPairing().catch(() => {}).finally(() => { openingPairing = false; });
  }
  $('tabs').hidden = !state.phone && !state.apiTokenHint && state.messages.length === 0;
  if ($('tabs').hidden) showTab('messages');
  renderSim();
  renderMessages();
  renderApi();
  renderSettings();
}

function showOffline(message) {
  $('sim').classList.add('grey');
  say('warn', message);
}
/** Shows one of the three screens: signing in, choosing a password, or the dashboard. */
function showScreen(name) {
  for (const screen of ['signin', 'choose', 'app']) $(screen).hidden = screen !== name;
  if (name === 'app') return;
  clearTimeout(timer);
  state = null;
  newToken = null;
}
function showSignIn() {
  showScreen('signin');
  api('/dash/first-time').then(({ firstTime }) => { $('first-time').hidden = !firstTime; }, () => {});
  $('signin-form').elements.password.focus();
}
function showChoosePassword() {
  showScreen('choose');
  $('choose-form').elements.next.focus();
}

async function refresh() {
  clearTimeout(timer);
  const mine = ++turn;
  try {
    const latest = await api(`/dash/state?show=${show}`);
    if (mine !== turn) return; // A newer request is on its way.
    state = latest;
    showScreen('app');
    render();
  } catch (error) {
    if (mine !== turn) return;
    if (error instanceof Unauthorized) return showSignIn();
    if (error instanceof MustChoosePassword) return showChoosePassword();
    if (state === null) showScreen('app');
    showOffline(error.message);
  }
  timer = setTimeout(refresh, document.hidden ? 15_000 : 2000);
}

// Pairing

async function openPairing() {
  const { code, link, qr, expiresInSeconds } = await api('/dash/pair', { origin: location.origin });
  pairing = { until: Date.now() + expiresInSeconds * 1000, before: state.phone?.pairedAt };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${qr.size} ${qr.size}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('QR code for {link}', { link }));
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', qr.path);
  path.setAttribute('fill', '#111312');
  svg.append(path);
  $('pairing-qr').replaceChildren(svg);
  $('pair-address').textContent = location.origin;
  $('pair-code').textContent = `${code.slice(0, 4)}-${code.slice(4)}`;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (local) {
    setNote($('pairing-warning'), 'Your phone cannot open "localhost". Open this dashboard with the computer\'s network address first, such as http://192.168.1.20:8080.', 'error');
  }
  renderSim();
}
function closePairing() {
  pairing = null;
}

// Actions

function showTab(name) {
  const before = TABS.find((tab) => !$(tab).hidden && tab !== name);
  $(name).classList.toggle('turned', Boolean(before) && [before, name].every((tab) => tab !== 'settings'));
  for (const tab of TABS) {
    const selected = tab === name;
    $(tab).hidden = !selected;
    $(`tab-${tab}`).setAttribute('aria-selected', selected);
    $(`tab-${tab}`).tabIndex = selected ? 0 : -1;
  }
  history.replaceState(null, '', name === 'messages' ? '/' : `#${name}`);
}
for (const [index, tab] of TABS.entries()) {
  $(`tab-${tab}`).addEventListener('click', () => showTab(tab));
  $(`tab-${tab}`).addEventListener('keydown', (event) => {
    const forward = document.documentElement.dir === 'rtl' ? -1 : 1;
    const step = { ArrowRight: forward, ArrowLeft: -forward }[event.key];
    if (!step) return;
    const target = TABS[(index + step + TABS.length) % TABS.length];
    showTab(target);
    $(`tab-${target}`).focus();
  });
}

$('signin-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const note = form.querySelector('.note');
  run(event.submitter ?? form.querySelector('button'), async () => {
    await api('/dash/login', { password: form.elements.password.value });
    form.reset();
    note.hidden = true;
    await refresh();
  }, (message) => setNote(note, message, 'error'));
});

$('choose-form').elements.show.addEventListener('change', (event) => {
  $('choose-form').elements.next.type = event.target.checked ? 'text' : 'password';
});
$('choose-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const note = form.querySelector('.note');
  run(form.querySelector('button'), async () => {
    await api('/dash/password', { next: form.elements.next.value });
    form.reset();
    form.elements.next.type = 'password';
    note.hidden = true;
    await refresh();
  }, (message) => setNote(note, message, 'error'));
});

function composeHint(text) {
  if (text) setNote($('compose-note'), text, 'error');
  else $('compose-note').hidden = true;
}
const phone = phoneField({ hint: composeHint });
$('list').addEventListener('click', (event) => {
  const row = event.target.closest('.number')?.closest('li');
  if (!row) return;
  phone.set(state.messages.find((m) => m.id === row.dataset.id).to);
  scrollTo({ top: 0, behavior: 'smooth' });
  $('compose').elements.text.focus({ preventScroll: true });
});

$('compose').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const { text } = form.elements;
  if (!text.value.trim()) {
    composeHint(t('Write a message first.'));
    text.focus();
    return;
  }
  const to = phone.check();
  if (!to) return;
  run(form.querySelector('button.primary'), async () => {
    await api('/dash/send', { to, text: text.value });
    flyAway(text);
    text.value = '';
    fitMessage();
    composeHint('');
    phone.clear(); // So that the next message never goes to the previous person by mistake.
    await refresh();
    text.focus();
  }, (message) => setNote($('compose-note'), message.replace('"to"', 'The number').replace('"text"', 'The message'), 'error'));
});
/** The message that was just sent rises into the sky. */
function flyAway(field) {
  const flying = make('p', 'flying', field.value);
  flying.dir = 'auto';
  flying.setAttribute('aria-hidden', 'true');
  const { font, letterSpacing } = getComputedStyle(field);
  const [from, card] = [field.getBoundingClientRect(), $('sim').getBoundingClientRect()];
  Object.assign(flying.style, {
    font, letterSpacing, left: `${from.left - card.left}px`, top: `${from.top - card.top}px`, width: `${from.width}px`, maxHeight: `${from.height}px`,
  });
  $('sim').append(flying);
  flying.addEventListener('animationend', () => flying.remove());
  setTimeout(() => flying.remove(), 1500); // Also when animations are turned off.
}
/** A short message is written large. The type gets smaller as the message gets longer. */
function fitMessage() {
  const { length } = $('compose').elements.text.value;
  $('compose').dataset.size = length <= 45 ? 'l' : length <= 130 ? 'm' : 's';
}
$('compose').elements.text.addEventListener('input', () => {
  fitMessage();
  if ($('compose').elements.text.value.trim() && !$('phone').classList.contains('wrong')) composeHint('');
});
$('compose').elements.text.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) $('compose').requestSubmit();
});

/** Older messages load when the end of the list comes near, or with the button. */
async function loadMore() {
  if ($('more').disabled || $('more').hidden) return;
  show += PAGE;
  await run($('more'), refresh);
}
$('more').addEventListener('click', loadMore);
new IntersectionObserver(([end]) => { if (end.isIntersecting) loadMore(); }, { rootMargin: '0px 0px 200px' }).observe($('more'));

$('cancel-waiting').addEventListener('click', async (event) => {
  const button = event.target;
  if (!(await confirmAction('Cancel waiting messages?', 'None of them will be sent.', 'Cancel messages'))) return;
  run(button, async () => { await api('/dash/cancel-waiting', {}); await refresh(); });
});

$('phone-replace').addEventListener('click', (event) => run(event.target, async () => {
  await openPairing();
  showTab('messages');
  scrollTo(0, 0);
}));
$('pairing-close').addEventListener('click', () => { closePairing(); renderSim(); });
$('phone-forget').addEventListener('click', async (event) => {
  const button = event.target;
  if (!(await confirmAction('Disconnect this phone?', 'Messages will wait until you connect a phone again.', 'Disconnect'))) return;
  run(button, async () => { await api('/dash/forget-phone', {}); await refresh(); });
});

async function createToken() {
  newToken = (await api('/dash/token', {})).token;
  await refresh();
}
$('token-create').addEventListener('click', (event) => run(event.target, createToken));
$('token-regenerate').addEventListener('click', async (event) => {
  const button = event.target;
  if (!(await confirmAction('Replace the token?', 'Systems that use the current token stop sending until you give them the new one.', 'Replace token'))) return;
  run(button, createToken);
});

async function copy(button, text) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // The clipboard API needs HTTPS; on a home network without it, use the older way.
    const area = document.createElement('textarea');
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  button.textContent = t('Copied');
  button.disabled = true;
  setTimeout(() => { button.textContent = label; button.disabled = false; }, 1500);
}
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', () => copy(button, $(button.dataset.copy).textContent));
}
$('copy-prompt').addEventListener('click', (event) => copy(event.target, promptText()));

$('limits').addEventListener('input', (event) => { event.currentTarget.dataset.edited = 'yes'; });
$('limits').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const note = form.querySelector('.note');
  run(form.querySelector('button'), async () => {
    await api('/dash/limits', { perMinute: form.elements.perMinute.valueAsNumber, perDay: form.elements.perDay.valueAsNumber });
    delete form.dataset.edited;
    setNote(note, 'Limits saved.', 'good');
    await refresh();
  }, (message) => setNote(note, message, 'error'));
});
$('password').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  const note = form.querySelector('.note');
  run(form.querySelector('button'), async () => {
    await api('/dash/password', { current: form.elements.current.value, next: form.elements.next.value });
    form.reset();
    setNote(note, 'Password changed. Other devices are signed out.', 'good');
  }, (message) => setNote(note, message, 'error'));
});
$('signout').addEventListener('click', (event) => run(event.target, async () => { await api('/dash/logout', {}); showSignIn(); }));

startLanguage(() => {
  drawnMessages = '';
  if (state) render();
  phone.draw();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && state) refresh(); });
showTab(TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'messages');
refresh();
