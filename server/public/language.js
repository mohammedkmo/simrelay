// The page is written in English. This file holds its Arabic and swaps the text in place.
const ARABIC = {
  // Signing in
  'Password': 'كلمة المرور',
  'Sign in': 'دخول',
  'First time here? The password is': 'أول مرة هنا؟ كلمة المرور هي',
  'Choose your own password. You sign in with it from now on.': 'اختر كلمة مرورك. ستدخل بها من الآن فصاعدًا.',
  'Use at least 10 characters.': 'استخدم 10 أحرف على الأقل.',
  'New password': 'كلمة مرور جديدة',
  'Show password': 'إظهار كلمة المرور',
  'Save': 'حفظ',

  // The SIM
  'No phone': 'لا يوجد هاتف',
  '{name} is ready': '{name} جاهز',
  '{name} is sending': '{name} يرسل الآن',
  'Almost there. Allow SMS in the app on {name}.': 'بقيت خطوة. اسمح بالرسائل القصيرة في التطبيق على {name}.',
  '{name} is offline, last seen {when}. Messages wait for it.': '{name} غير متصل، آخر ظهور {when}. الرسائل تنتظره.',
  'Daily limit reached. The rest go out as room frees up.': 'اكتمل الحد اليومي. ستُرسل البقية كلما توفر مكان.',
  'Pausing for a moment, to stay within {limit} a minute.': 'توقف قصير، للبقاء ضمن {limit} في الدقيقة.',
  '{left} of {limit} left': 'بقي {left} من {limit}',
  '{used} of {limit} sent in the last 24 hours.': 'أُرسلت {used} من {limit} خلال آخر 24 ساعة.',
  'Write a message': 'اكتب رسالتك',
  'Write a message first.': 'اكتب رسالتك أولًا.',
  'Write the phone number first.': 'اكتب رقم الهاتف أولًا.',
  'This number is too short. Digits missing: {n}.': 'الرقم قصير. الأرقام الناقصة: {n}.',
  'This number is too short.': 'الرقم قصير.',
  'This number is too long for {country}.': 'الرقم أطول من أرقام {country}.',
  'This is not a mobile number in {country}. Check the number and the country.': 'هذا ليس رقم هاتف محمول في {country}. تحقق من الرقم والبلد.',
  'Country: {country}': 'البلد: {country}',
  'Search country or code': 'ابحث عن بلد أو رمز',
  'Countries': 'البلدان',
  'No country matches.': 'لا يوجد بلد مطابق.',
  'Write to this number': 'اكتب إلى هذا الرقم',
  'Load more': 'عرض المزيد',
  'Only the latest {n} messages are shown.': 'تظهر آخر {n} رسالة فقط.',

  // Pairing
  'Connect your phone.': 'اربط هاتفك.',
  'Scan this with the Android phone that holds your SIM. It installs the app and connects it.': 'امسحه بهاتف أندرويد الذي فيه شريحتك. سيثبّت التطبيق ويربطه.',
  'Already have the app? Enter this address and code in it:': 'التطبيق موجود لديك؟ أدخل فيه هذا العنوان والرمز:',
  'Cancel': 'إلغاء',
  'QR code for {link}': 'رمز QR للرابط {link}',
  'Your phone cannot open "localhost". Open this dashboard with the computer\'s network address first, such as http://192.168.1.20:8080.': 'لا يستطيع هاتفك فتح "localhost". افتح هذه اللوحة أولًا بعنوان الحاسوب على الشبكة، مثل http://192.168.1.20:8080.',

  // Messages
  'Sections': 'الأقسام',
  'Messages': 'الرسائل',
  'API': 'الربط البرمجي',
  'Settings': 'الإعدادات',
  'Phone number': 'رقم الهاتف',
  'Message': 'الرسالة',
  'Send': 'إرسال',
  'Cancel them': 'إلغاؤها',
  'Your messages come out here. Send one to your own number to try it.': 'تخرج رسائلك من هنا. أرسل واحدة إلى رقمك للتجربة.',
  'Earlier': 'سابقًا',
  'Waiting': 'في الانتظار',
  'Sending': 'جارٍ الإرسال',
  'Sent': 'أُرسلت',
  'Delivered': 'وصلت',
  'Failed': 'لم تُرسل',
  'just now': 'الآن',

  // API
  'Send from your own system.': 'أرسل من نظامك.',
  'Create a token, then send any message with a single request.': 'أنشئ رمز وصول، ثم أرسل أي رسالة بطلب واحد.',
  'Create token': 'إنشاء رمز وصول',
  'Your token. Copy it now. For your security, it is not shown again.': 'رمز الوصول. انسخه الآن. حفاظًا على أمانك، لن يظهر مرة أخرى.',
  'Copy token': 'نسخ الرمز',
  'Copy': 'نسخ',
  'Copied': 'تم النسخ',
  'Copy for Claude or ChatGPT': 'نسخ إلى Claude أو ChatGPT',
  'Your token ends in': 'ينتهي رمز وصولك بـ',
  'Replace token': 'استبدال الرمز',

  // Settings
  'Sending limits': 'حدود الإرسال',
  'Messages over a limit wait and go out when there is room. A long message counts as more than one.': 'الرسائل التي تتجاوز الحد تنتظر وتُرسل عند توفر مكان. الرسالة الطويلة تُحسب أكثر من واحدة.',
  'Per minute': 'في الدقيقة',
  'Per day': 'في اليوم',
  'Save limits': 'حفظ الحدود',
  'Limits saved.': 'حُفظت الحدود.',
  'Phone': 'الهاتف',
  'Messages go out through {name}.': 'تُرسل الرسائل عبر {name}.',
  'Connect a different phone': 'ربط هاتف آخر',
  'Disconnect': 'قطع الاتصال',
  'Current': 'الحالية',
  'New': 'الجديدة',
  'Change password': 'تغيير كلمة المرور',
  'Password changed. Other devices are signed out.': 'تغيّرت كلمة المرور، وسُجّل خروج الأجهزة الأخرى.',
  'Sign out': 'تسجيل الخروج',

  // Questions
  'Go back': 'رجوع',
  'Cancel waiting messages?': 'إلغاء الرسائل المنتظرة؟',
  'None of them will be sent.': 'لن تُرسل أي منها.',
  'Cancel messages': 'إلغاء الرسائل',
  'Disconnect this phone?': 'قطع اتصال هذا الهاتف؟',
  'Messages will wait until you connect a phone again.': 'ستنتظر الرسائل حتى تربط هاتفًا مرة أخرى.',
  'Replace the token?': 'استبدال رمز الوصول؟',
  'Systems that use the current token stop sending until you give them the new one.': 'الأنظمة التي تستخدم الرمز الحالي ستتوقف عن الإرسال حتى تعطيها الرمز الجديد.',

  // The page a phone opens after scanning
  'Connect this phone to SimRelay': 'ربط هذا الهاتف بـ SimRelay',
  'Connect this phone.': 'اربط هذا الهاتف.',
  'Install the app': 'ثبّت التطبيق',
  'If Android asks, allow your browser to install apps. Skip this if SimRelay is already on this phone.': 'إذا سألك أندرويد، اسمح للمتصفح بتثبيت التطبيقات. تجاوز هذه الخطوة إذا كان SimRelay على هذا الهاتف.',
  'Download SimRelay': 'تنزيل SimRelay',
  'Come back here and open it': 'ارجع إلى هنا وافتحه',
  'The address and code are filled in for you. Tap Connect in the app.': 'العنوان والرمز مكتوبان لك. اضغط «ربط» في التطبيق.',
  'Open SimRelay': 'فتح SimRelay',
  'If the app does not open, start it yourself and enter this code:': 'إذا لم يفتح التطبيق، افتحه بنفسك وأدخل هذا الرمز:',
  'This link has no pairing code. Open the dashboard and scan the code again.': 'لا يوجد رمز ربط في هذا الرابط. افتح لوحة التحكم وامسح الرمز مرة أخرى.',

  // Answers from the server
  'The server is not answering. Check your connection.': 'الخادم لا يستجيب. تحقق من اتصالك.',
  'Something went wrong on the server.': 'حدث خطأ في الخادم.',
  'Wrong password.': 'كلمة المرور غير صحيحة.',
  'The current password is wrong.': 'كلمة المرور الحالية غير صحيحة.',
  'The new password needs at least 10 characters.': 'يجب أن تتكون كلمة المرور الجديدة من 10 أحرف على الأقل.',
  'This password is easy to guess. Choose another one.': 'كلمة المرور هذه سهلة التخمين. اختر كلمة أخرى.',
  'The first password only works for 30 minutes. Restart SimRelay on your server, then sign in.':
    'تعمل كلمة المرور الأولى لمدة 30 دقيقة فقط. أعد تشغيل SimRelay على خادمك ثم سجّل الدخول.',
  'Choose a password that is different from the first one.': 'اختر كلمة مرور مختلفة عن الأولى.',
  'The server is busy. Try again in a moment.': 'الخادم مشغول. حاول مرة أخرى بعد لحظات.',
  'Too many wrong attempts. Try again in 15 minutes.': 'محاولات خاطئة كثيرة. حاول مرة أخرى بعد 15 دقيقة.',
  'The number must be a phone number with 7 to 15 digits, for example "+9647701234567".': 'يجب أن يتكون رقم الهاتف من 7 إلى 15 رقمًا، مثل \u2066+9647701234567\u2069.',
  'The message must be a non-empty string.': 'اكتب رسالة أولًا.',
  'The message is too long. It would be sent as more than {n} SMS.': 'الرسالة طويلة جدًا، وستُرسل في أكثر من {n} رسائل قصيرة.',
  'The queue is full. Wait for the phone to send some messages first.': 'قائمة الانتظار ممتلئة. انتظر حتى يرسل الهاتف بعض الرسائل.',
  'Per minute must be between 1 and {n}. Android blocks anything faster.': 'يجب أن يكون الحد في الدقيقة بين 1 و{n}. أندرويد يمنع ما هو أسرع.',
  'Per day must be between 1 and {n}.': 'يجب أن يكون الحد في اليوم بين 1 و{n}.',

  // Why a message was not sent
  'Cancelled.': 'أُلغيت.',
  'The phone did not report back, so this may or may not have been sent.': 'لم يصل ردّ من الهاتف، لذا قد تكون أُرسلت أو لم تُرسل.',
  'The phone is in airplane mode.': 'الهاتف في وضع الطيران.',
  'The phone has no mobile signal.': 'لا توجد شبكة على الهاتف.',
  'Android stopped this because too many SMS were sent in a minute.': 'أوقفها أندرويد لأن رسائل كثيرة أُرسلت في دقيقة واحدة.',
  'Android blocked this number because it looks like a premium service.': 'منع أندرويد هذا الرقم لأنه يبدو خدمة مدفوعة.',
  'Choose which SIM to use for SMS in the phone’s settings.': 'اختر شريحة الرسائل القصيرة في إعدادات الهاتف.',
  'The network refused it. Check the number and the SIM’s balance. (Code {n})': 'رفضتها الشبكة. تحقق من الرقم ومن رصيد الشريحة. (الرمز {n})',
  'The network could not deliver it to this number.': 'لم تستطع الشبكة توصيلها إلى هذا الرقم.',
};

const saved = localStorage.getItem('language');
export let language = saved ?? (navigator.language.startsWith('ar') ? 'ar' : 'en');

/** Translates one text. Parts in braces, such as {name}, are filled in from `values`. */
export function t(english, values = {}) {
  let text = english;
  if (language === 'ar') {
    text = ARABIC[english];
    if (text === undefined) {
      // A finished text from the server or the phone may have a number where the list has {n}.
      const number = english.match(/\d+(?=\D*$)/)?.[0];
      const pattern = number && ARABIC[english.replace(/\d+(?=\D*$)/, '{n}')];
      text = pattern ? pattern.replace('{n}', number) : english;
    }
  }
  return text.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole);
}

export function waitingText(count) {
  if (language !== 'ar') return count === 1 ? '1 message is waiting' : `${count} messages are waiting`;
  if (count === 1) return 'رسالة واحدة في الانتظار';
  if (count === 2) return 'رسالتان في الانتظار';
  const few = count % 100 >= 3 && count % 100 <= 10;
  return `${count} ${few ? 'رسائل' : 'رسالة'} في الانتظار`;
}

/** Dates and "5 minutes ago", in the chosen language and with the digits 0 to 9. */
const locale = () => (language === 'ar' ? 'ar-u-nu-latn' : undefined);
export function ago(time) {
  const seconds = Math.max(0, Math.round((Date.now() - time) / 1000));
  if (seconds < 60) return t('just now');
  if (seconds < 3600) {
    return new Intl.RelativeTimeFormat(locale() ?? 'en', { numeric: 'always' }).format(-Math.floor(seconds / 60), 'minute');
  }
  const date = new Date(time);
  const clock = date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return clock;
  return `${date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' })}${language === 'ar' ? '،' : ','} ${clock}`;
}

const regions = {};
/** A country's name in the page's language, or in the given one. */
export function countryName(country, into = language) {
  regions[into] ??= new Intl.DisplayNames([into], { type: 'region' });
  return regions[into].of(country);
}

/** A message's time: how long ago in the first hour, then the clock, then the date. */
export function moment(time) {
  const date = new Date(time);
  const today = date.toDateString() === new Date().toDateString();
  const minutes = Math.max(0, Math.floor((Date.now() - time) / 60_000));
  if (!today) return { today, text: date.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) };
  if (minutes < 1) return { today, text: t('just now') };
  if (minutes < 60) return { today, text: new Intl.RelativeTimeFormat(locale() ?? 'en', { style: 'narrow' }).format(-minutes, 'minute') };
  return { today, text: date.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' }) };
}

// Everything written in the page itself, remembered in English so that it can be switched both ways.
const written = [];
const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
while (walker.nextNode()) {
  const node = walker.currentNode;
  const english = node.data.trim().replace(/\s+/g, ' ');
  if (english in ARABIC) written.push((text) => { node.data = node.data.replace(node.data.trim(), text(english)); });
}
for (const name of ['placeholder', 'aria-label']) {
  for (const el of document.querySelectorAll(`[${name}]`)) {
    const english = el.getAttribute(name);
    if (english in ARABIC) written.push((text) => el.setAttribute(name, text(english)));
  }
}
const title = document.title;

function apply() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.title = t(title);
  for (const write of written) write(t);
  for (const button of document.querySelectorAll('.language')) {
    button.textContent = language === 'ar' ? 'English' : 'العربية';
    button.lang = language === 'ar' ? 'en' : 'ar';
  }
}

/** Shows the page in the chosen language, and calls `changed` when the person switches. */
export function startLanguage(changed = () => {}) {
  apply();
  for (const button of document.querySelectorAll('.language')) {
    button.addEventListener('click', () => {
      language = language === 'ar' ? 'en' : 'ar';
      localStorage.setItem('language', language);
      apply();
      changed();
    });
  }
}
