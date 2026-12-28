import { countParts } from './sms.js';

// The host serves both, and browsers only let a secure page copy text.
if (location.href.startsWith('http://simrelay.mohammedk.me')) location.protocol = 'https:';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const ARABIC = {
  title: 'SimRelay: أرسل الرسائل القصيرة من شريحتك',
  copied: 'تم النسخ',
  next: 'الصقه الآن في مساعدك الذكي وأرسله. الأمر بالإنجليزية، لكنه سيجيبك بلغتك.',
  blocked: 'المتصفح منع النسخ. الأمر محدد في الأسفل، انسخه بنفسك.',
  less: 'اعرض جزءًا منه',
  count: (n) => (n === 1 ? 'رسالة قصيرة واحدة' : n === 2 ? 'رسالتان قصيرتان' : `${n} رسائل قصيرة`),
};
const ENGLISH = {
  title: document.title,
  copied: 'Copied',
  next: 'Now paste it into your AI assistant and send it.',
  blocked: 'Your browser blocked copying. The prompt below is selected, so copy it yourself.',
  less: 'Show less',
  count: (n) => `${n} SMS`,
};
let words = ENGLISH;

// The page is written in English, and each text carries its Arabic one.
const texts = [...document.querySelectorAll('[data-ar]')].map((el) => ({ el, en: el.textContent, ar: el.dataset.ar }));
const labelled = [...document.querySelectorAll('[data-ar-label]')].map((el) => ({ el, en: el.ariaLabel, ar: el.dataset.arLabel }));
function speak(lang) {
  words = lang === 'ar' ? ARABIC : ENGLISH;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = words.title;
  for (const text of texts) text.el[text.el.id === 'text' ? 'value' : 'textContent'] = text[lang];
  for (const label of labelled) label.el.ariaLabel = label[lang];
  $('language').textContent = lang === 'ar' ? 'English' : 'العربية';
  $('language').lang = lang === 'ar' ? 'en' : 'ar';
  shorten(true);
  showRequest();
}
function remembered() {
  try { return localStorage.getItem('language'); } catch { return null; }
}
$('language').hidden = false;
$('language').addEventListener('click', () => {
  const lang = root.lang === 'ar' ? 'en' : 'ar';
  speak(lang);
  history.replaceState(null, '', lang === 'ar' ? '?lang=ar' : location.pathname);
  try { localStorage.setItem('language', lang); } catch { /* It just is not remembered. */ }
});

function shorten(short) {
  $('slip').classList.toggle('short', short);
  $('more').hidden = false;
  $('more').ariaExpanded = String(!short);
  $('more').textContent = short ? texts.find(({ el }) => el === $('more'))[root.lang] : words.less;
}
$('more').addEventListener('click', () => shorten(!$('slip').classList.contains('short')));

function sendBubble() {
  $('bubble').classList.remove('fly');
  void $('bubble').offsetWidth; // Lets the same animation start again.
  $('bubble').classList.add('fly');
}
let resetting;
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const note = document.querySelector('.act .glass');
    try {
      await navigator.clipboard.writeText($('prompt').textContent);
    } catch {
      shorten(false);
      getSelection().selectAllChildren($('prompt'));
      note.textContent = words.blocked;
      $('slip').scrollIntoView({ block: 'start' });
      return;
    }
    button.textContent = words.copied;
    note.textContent = words.next;
    sendBubble();
    clearTimeout(resetting);
    resetting = setTimeout(() => {
      for (const { el, ...text } of texts) if (el.hasAttribute('data-copy')) el.textContent = text[root.lang];
    }, 2500);
  });
}

function showRequest() {
  const text = $('text').value;
  const body = `{"to": "+9647701234567", "text": ${JSON.stringify(text)}}`.replaceAll("'", "'\\''");
  $('request').textContent = `curl -X POST https://sms.example.com/api/send \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '${body}'`;
  $('count').textContent = words.count(countParts(text));
}
$('text').addEventListener('input', showRequest);

const asked = new URLSearchParams(location.search).get('lang') ?? remembered() ?? navigator.language;
speak(asked?.startsWith('ar') ? 'ar' : 'en');
setTimeout(sendBubble, 1300);
