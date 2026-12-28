// The phone number field: a country, then the number, checked while it is typed.
import { countryName, t } from '/language.js';
import { callingCode, COUNTRIES, formatDigits, readNumber } from '/number.js';

const $ = (id) => document.getElementById(id);
const flag = (country) => String.fromCodePoint(...[...country].map((letter) => 0x1f1a5 + letter.charCodeAt(0)));
const DIGITS = /[\d٠-٩۰-۹]/g;
const countDigits = (text) => text.match(DIGITS)?.length ?? 0;

/** `hint(text)` shows what is wrong with the number, and `hint('')` takes it away. */
export function phoneField({ hint }) {
  const [field, input, button, panel, search, list] = ['phone', 'to', 'country', 'countries', 'country-search', 'country-list'].map($);
  let examples = {};
  let used = []; // The countries of recent messages, listed first.
  let now = readNumber('', localStorage.getItem('country') ?? guessCountry());
  let hinted = false;

  fetch('/phone-examples.json').then((res) => res.json()).then((data) => { examples = data; draw(); }, () => {});

  function draw() {
    const { country, digits, number, problem } = now;
    const text = formatDigits(digits, country);
    if (input.value !== text) input.value = text;
    input.placeholder = formatDigits(examples[country] ?? '', country);
    button.querySelector('.flag').textContent = flag(country);
    button.querySelector('.code').textContent = `+${callingCode(country)}`;
    button.setAttribute('aria-label', t('Country: {country}', { country: `${countryName(country)} +${callingCode(country)}` }));
    field.classList.toggle('valid', Boolean(number));
    field.classList.toggle('wrong', hinted);
    input.setAttribute('aria-invalid', hinted);
  }
  function explain() {
    const country = countryName(now.country);
    const text = {
      empty: () => t('Write the phone number first.'),
      short: () => (now.missing ? t('This number is too short. Digits missing: {n}.', { n: now.missing }) : t('This number is too short.')),
      long: () => t('This number is too long for {country}.', { country }),
      wrong: () => t('This is not a mobile number in {country}. Check the number and the country.', { country }),
    }[now.problem]?.() ?? '';
    hinted = Boolean(text);
    hint(text);
  }
  function calm() {
    if (hinted) hint('');
    hinted = false;
  }
  function choose(country, digits = now.digits) {
    now = readNumber(digits, country, examples);
    localStorage.setItem('country', now.country);
    calm();
    if (now.problem === 'wrong' || now.problem === 'long') explain();
    draw();
  }

  input.addEventListener('input', (event) => {
    let typed = input.value;
    let after = countDigits(typed.slice(input.selectionEnd));
    if (event.inputType === 'deleteContentBackward' && countDigits(typed) === countDigits(now.digits) && typed !== now.digits) {
      // Only a space was deleted, so the digit before it goes too.
      const at = input.selectionEnd;
      typed = typed.slice(0, at).replace(/\d(\D*)$/, '$1') + typed.slice(at);
    }
    const next = readNumber(typed, now.country, examples);
    if (next.problem === 'long' && now.problem !== 'long' && event.inputType === 'insertText') {
      // There is no such number, so the extra digit is not taken.
      after = Math.min(after, countDigits(now.digits));
      field.classList.remove('nudge');
      void field.offsetWidth; // Lets the same animation start again.
      field.classList.add('nudge');
    } else {
      if (next.country !== now.country) localStorage.setItem('country', next.country);
      now = next;
      calm();
      if (now.problem === 'wrong' || now.problem === 'long') explain();
    }
    draw();
    // Keep the cursor between the same digits, whatever the spaces did.
    let at = input.value.length;
    for (let left = after; left > 0 && at > 0; at -= 1) if (/\d/.test(input.value[at - 1])) left -= 1;
    input.setSelectionRange(at, at);
  });
  input.addEventListener('blur', (event) => {
    if (now.problem && now.problem !== 'empty' && event.relatedTarget !== button) { explain(); draw(); }
  });

  // Choosing a country

  let active = 0;
  const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function matches() {
    const all = COUNTRIES.map((country) => ({ country, name: countryName(country) }))
      .sort((a, b) => a.name.localeCompare(b.name, document.documentElement.lang));
    const query = plain(search.value.trim()).replace(/^(\+|00)/, '');
    if (!query) {
      const first = [...new Set([now.country, ...used])];
      return [...first.map((country) => all.find((c) => c.country === country)), ...all.filter((c) => !first.includes(c.country))];
    }
    const rank = ({ country, name }) => {
      if (/^\d+$/.test(query)) return [callingCode(country) === query, callingCode(country).startsWith(query)].indexOf(true);
      const names = [name, countryName(country, 'en')].map(plain);
      return [names.some((n) => n.startsWith(query)), country.toLowerCase() === query, names.some((n) => n.includes(query))].indexOf(true);
    };
    return all.map((c) => ({ ...c, rank: rank(c) })).filter((c) => c.rank >= 0).sort((a, b) => a.rank - b.rank);
  }
  function drawList() {
    const rows = matches().map(({ country, name }, index) => {
      const row = document.createElement('li');
      row.id = `country-${country}`;
      row.role = 'option';
      row.dataset.country = country;
      row.setAttribute('aria-selected', index === active);
      const parts = [['flag', flag(country)], ['name', name], ['code', `+${callingCode(country)}`]].map(([className, text]) => {
        const span = document.createElement('span');
        span.className = className;
        span.textContent = text;
        return span;
      });
      parts[2].dir = 'ltr';
      row.append(...parts);
      return row;
    });
    list.replaceChildren(...rows);
    $('country-none').hidden = rows.length > 0;
    activate(active);
  }
  function activate(index) {
    const rows = [...list.children];
    active = Math.max(0, Math.min(index, rows.length - 1));
    rows.forEach((row, i) => row.setAttribute('aria-selected', i === active));
    rows[active]?.scrollIntoView({ block: 'nearest' });
    search.setAttribute('aria-activedescendant', rows[active]?.id ?? '');
  }
  function place() {
    const box = field.getBoundingClientRect();
    const [above, below] = [box.top - 24, innerHeight - box.bottom - 24];
    const up = above > below;
    Object.assign(panel.style, {
      left: `${box.left}px`,
      width: `${Math.min(box.width, 352)}px`,
      maxHeight: `${Math.min(400, up ? above : below)}px`,
      top: up ? 'auto' : `${box.bottom + 8}px`,
      bottom: up ? `${innerHeight - box.top + 8}px` : 'auto',
    });
  }
  function pick(row) {
    if (!row) return;
    panel.hidePopover();
    choose(row.dataset.country);
    input.focus();
  }
  panel.addEventListener('beforetoggle', (event) => {
    button.setAttribute('aria-expanded', event.newState === 'open');
    if (event.newState !== 'open') return;
    search.value = '';
    active = 0;
    place();
  });
  panel.addEventListener('toggle', (event) => {
    if (event.newState !== 'open') return;
    drawList();
    list.scrollTop = 0;
    if (matchMedia('(hover: hover)').matches) search.focus(); // On a phone, the keyboard would cover the list.
  });
  for (const change of ['scroll', 'resize']) addEventListener(change, () => { if (panel.matches(':popover-open')) place(); }, { passive: true });
  search.addEventListener('input', () => { active = 0; drawList(); });
  search.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) activate(active + step);
    else if (event.key === 'Enter') pick(list.children[active]);
    else if (event.key === 'Escape') panel.hidePopover();
    else return;
    event.preventDefault();
  });
  list.addEventListener('click', (event) => pick(event.target.closest('li')));

  draw();
  return {
    /** Draws it again, in the page's language. */
    draw() {
      if (hinted) explain();
      draw();
    },
    /** The full number, or null after pointing out what is wrong with it. */
    check() {
      if (now.number) return now.number;
      explain();
      draw();
      input.focus();
      return null;
    },
    set(number) { choose(now.country, number); },
    clear() { choose(now.country, ''); },
    /** Learns from the numbers of recent messages. */
    learn(numbers) {
      used = [...new Set(numbers.map((number) => readNumber(number, now.country).country))].slice(0, 4);
      if (used.length && !localStorage.getItem('country') && now.problem === 'empty') choose(used[0]);
    },
  };
}

/** The country of the computer's time zone, or else the one of its language. */
function guessCountry() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const here = COUNTRIES.find((country) => {
    try {
      const place = new Intl.Locale(`und-${country}`);
      return (place.getTimeZones?.() ?? place.timeZones)?.includes(zone);
    } catch {
      return false;
    }
  });
  const region = new Intl.Locale(navigator.language).maximize().region;
  return here ?? (COUNTRIES.includes(region) ? region : 'US');
}
