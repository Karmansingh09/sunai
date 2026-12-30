// Turn what a person ran into on a page into a letter the people who run that
// page can act on. Pure text in, text out: no page HTML is needed, so it works
// on a phone with a screen reader running.
//
// Each symptom is written three ways: how the person would say it, what a
// developer should check, and the WCAG success criterion it falls under.

export const SYMPTOMS = [
  {
    id: 'button-unnamed', wcag: '4.1.2',
    en: { pick: 'A button that only said "button"', said: 'A button is announced only as "button", with no name, so I could not tell what it does.', check: 'Give every button a text name: visible text, or aria-label on icon-only buttons.' },
    hi: { pick: 'एक बटन जो केवल "बटन" बोला', said: 'एक बटन केवल "बटन" बोला जाता है, उसका कोई नाम नहीं है, इसलिए मुझे पता नहीं चला कि वह क्या करता है।', check: 'हर बटन को नाम दें: दिखने वाला टेक्स्ट, या केवल आइकन वाले बटन पर aria-label।' },
  },
  {
    id: 'field-unnamed', wcag: '3.3.2, 4.1.2',
    en: { pick: 'A box to type in, with no name', said: 'A form field is announced only as "edit text", so I did not know what to type in it.', check: 'Connect a visible <label> to every input, select and textarea.' },
    hi: { pick: 'लिखने का एक बॉक्स, जिसका कोई नाम नहीं', said: 'फ़ॉर्म का एक बॉक्स केवल "संपादन बॉक्स" बोला जाता है, इसलिए मुझे पता नहीं चला कि उसमें क्या लिखना है।', check: 'हर input, select और textarea के साथ दिखने वाला <label> जोड़ें।' },
  },
  {
    id: 'captcha', wcag: '1.1.1',
    en: { pick: 'A picture code I could not read', said: 'A security code is shown only as a picture, with no audio or other alternative, so I could not get past it.', check: 'Offer a non-visual alternative to the picture code, or remove it.' },
    hi: { pick: 'चित्र वाला कोड, जो मैं पढ़ नहीं सका', said: 'सुरक्षा कोड केवल चित्र में दिखाया गया है, उसका ऑडियो या कोई और विकल्प नहीं है, इसलिए मैं आगे नहीं बढ़ सका।', check: 'चित्र वाले कोड का ऐसा विकल्प दें जिसे देखे बिना इस्तेमाल किया जा सके, या उसे हटा दें।' },
  },
  {
    id: 'unreachable', wcag: '2.1.1',
    en: { pick: 'Something I could not reach or press', said: 'A control on the page cannot be reached or pressed with the keyboard or with screen reader gestures.', check: 'Use real <button> and <a href> elements, not clickable <div>s, so every control takes focus.' },
    hi: { pick: 'कोई चीज़ जिस तक मैं पहुँच या दबा नहीं सका', said: 'पेज का एक नियंत्रण कीबोर्ड या स्क्रीन रीडर के इशारों से न तो मिलता है, न दबता है।', check: 'क्लिक होने वाले <div> की जगह असली <button> और <a href> इस्तेमाल करें, ताकि हर नियंत्रण पर फ़ोकस आ सके।' },
  },
  {
    id: 'links-vague', wcag: '2.4.4',
    en: { pick: 'Links that said only "click here", or nothing', said: 'Several links are announced as "click here", "read more" or just a web address, so I could not tell where they go.', check: 'Write link text that makes sense alone; give image links a text alternative.' },
    hi: { pick: 'लिंक जो केवल "click here" बोले, या कुछ नहीं', said: 'कई लिंक "click here", "read more" या केवल वेब पता बोलते हैं, इसलिए पता नहीं चलता कि वे कहाँ ले जाते हैं।', check: 'लिंक का टेक्स्ट ऐसा लिखें जो अकेले भी समझ आए; चित्र वाले लिंक को टेक्स्ट विकल्प दें।' },
  },
  {
    id: 'images', wcag: '1.1.1',
    en: { pick: 'Pictures with no description', said: 'Pictures that carry information have no description, so I heard a file name or nothing at all.', check: 'Add alt text to informative images; use alt="" on decorative ones.' },
    hi: { pick: 'चित्र जिनका कोई वर्णन नहीं', said: 'जानकारी देने वाले चित्रों का कोई वर्णन नहीं है, इसलिए मुझे फ़ाइल का नाम सुनाई दिया या कुछ भी नहीं।', check: 'जानकारी वाले चित्रों में alt टेक्स्ट जोड़ें; सजावटी चित्रों पर alt="" रखें।' },
  },
  {
    id: 'timeout', wcag: '2.2.1',
    en: { pick: 'Time ran out before I finished', said: 'The page timed out before I could finish, and I was not warned or offered more time.', check: 'Warn before a session ends and let the person extend it.' },
    hi: { pick: 'मेरे पूरा करने से पहले समय खत्म हो गया', said: 'मेरे काम पूरा करने से पहले पेज का समय खत्म हो गया, और न चेतावनी मिली, न और समय।', check: 'सत्र खत्म होने से पहले चेतावनी दें और समय बढ़ाने का विकल्प दें।' },
  },
  {
    id: 'error-silent', wcag: '3.3.1, 4.1.3',
    en: { pick: 'An error I was never told about', said: 'When something went wrong, the error was shown on screen but never announced, so I did not know why the form would not go through.', check: 'Announce errors (role="alert" or aria-live) and tie each message to its field.' },
    hi: { pick: 'एक गलती, जिसके बारे में मुझे बताया ही नहीं गया', said: 'जब कुछ गलत हुआ, तो गलती स्क्रीन पर दिखी पर बोली नहीं गई, इसलिए मुझे पता नहीं चला कि फ़ॉर्म आगे क्यों नहीं बढ़ रहा।', check: 'गलतियों की घोषणा करें (role="alert" या aria-live) और हर संदेश को उसके फ़ील्ड से जोड़ें।' },
  },
  {
    id: 'no-headings', wcag: '1.3.1, 2.4.6',
    en: { pick: 'No headings to move around by', said: 'The page has no headings, so I could not jump between sections and had to listen to everything.', check: 'Mark section titles as real headings (<h1> to <h3>) in order.' },
    hi: { pick: 'घूमने के लिए कोई शीर्षक नहीं', said: 'पेज पर कोई शीर्षक नहीं है, इसलिए मैं एक हिस्से से दूसरे पर नहीं जा सका और सब कुछ सुनना पड़ा।', check: 'हिस्सों के नामों को क्रम से असली शीर्षक (<h1> से <h3>) बनाएँ।' },
  },
  {
    id: 'trap', wcag: '2.1.2',
    en: { pick: 'A pop-up or calendar I could not use or leave', said: 'A pop-up or date picker opened that I could not operate or get out of.', check: 'Make dialogs and date pickers keyboard-operable, move focus into them, and let Escape close them.' },
    hi: { pick: 'एक पॉप-अप या कैलेंडर, जिसे न चला सका न छोड़ सका', said: 'एक पॉप-अप या तारीख चुनने का बॉक्स खुला, जिसे मैं न चला सका, न उससे बाहर निकल सका।', check: 'डायलॉग और तारीख चुनने वाले बॉक्स को कीबोर्ड से चलने लायक बनाएँ, फ़ोकस उनके अंदर ले जाएँ, और Escape से बंद होने दें।' },
  },
];

const TEXT = {
  en: {
    subject: (site) => `Accessibility problem on ${site}`,
    hello: 'Hello,',
    intro: (reader) => `I use ${reader || 'a screen reader'} because I am blind or have low vision, and I could not complete a task on your website.`,
    page: 'Page:', task: 'What I was trying to do:',
    happened: 'What happened:',
    dev: 'For your developers, what to check:',
    found: 'An automated check of the page markup (Sunai) also heard these:',
    heardAs: 'heard as', where: 'where',
    india: 'For reference: in India, the Rights of Persons with Disabilities Act, 2016 and its Rules require information and communication technology to be accessible, and the Guidelines for Indian Government Websites follow WCAG. This note is not legal advice.',
    ask: 'Could you tell me when this will be fixed, or how I can complete this task in the meantime? I am glad to test a fix.',
    thanks: 'Thank you,',
    wcag: 'WCAG',
  },
  hi: {
    subject: (site) => `${site} पर सुलभता की समस्या`,
    hello: 'नमस्ते,',
    intro: (reader) => `मैं दृष्टिबाधित हूँ और ${reader || 'स्क्रीन रीडर'} का उपयोग करता/करती हूँ। आपकी वेबसाइट पर मैं एक काम पूरा नहीं कर सका/सकी।`,
    page: 'पेज:', task: 'मैं क्या करने की कोशिश कर रहा/रही था/थी:',
    happened: 'क्या हुआ:',
    dev: 'आपके डेवलपर के लिए, क्या जाँचें:',
    found: 'पेज के कोड की एक स्वचालित जाँच (सुनाई) में ये भी मिला:',
    heardAs: 'सुनाई दिया', where: 'कहाँ',
    india: 'संदर्भ के लिए: भारत में दिव्यांगजन अधिकार अधिनियम, 2016 और उसके नियम सूचना और संचार प्रौद्योगिकी को सुलभ बनाना अनिवार्य करते हैं, और भारत सरकार की वेबसाइटों के दिशानिर्देश WCAG का पालन करते हैं। यह कानूनी सलाह नहीं है।',
    ask: 'कृपया बताएँ कि यह कब तक ठीक होगा, या तब तक मैं यह काम कैसे पूरा कर सकता/सकती हूँ। मैं सुधार की जाँच करने में मदद के लिए तैयार हूँ।',
    thanks: 'धन्यवाद,',
    wcag: 'WCAG',
  },
};

const one = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

export function siteOf(url) {
  const u = one(url);
  if (!u) return '';
  try { return new URL(/^[a-z]+:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return u.slice(0, 60); }
}

/**
 * Build the letter.
 * `symptoms` is a list of ids from SYMPTOMS; `findings` is an optional list of
 * { title, say, sel } from a Sunai check of the same page.
 * Returns { subject, body }.
 */
export function buildLetter({ lang = 'en', url = '', task = '', reader = '', name = '', symptoms = [], findings = [], india = false } = {}) {
  const t = TEXT[lang] || TEXT.en;
  const code = TEXT[lang] ? lang : 'en';
  const picked = SYMPTOMS.filter((s) => symptoms.includes(s.id));
  const site = siteOf(url);
  const lines = [t.hello, '', t.intro(one(reader))];
  if (one(task)) lines.push('', t.task, one(task));
  if (one(url)) lines.push('', `${t.page} ${one(url)}`);
  if (picked.length) {
    lines.push('', t.happened);
    picked.forEach((s, k) => lines.push(`${k + 1}. ${s[code].said}`));
    lines.push('', t.dev);
    picked.forEach((s, k) => lines.push(`${k + 1}. ${s[code].check} (${t.wcag} ${s.wcag})`));
  }
  const extra = findings.slice(0, 8);
  if (extra.length) {
    lines.push('', t.found);
    for (const f of extra) lines.push(`- ${one(f.title)}: ${t.heardAs} "${one(f.say)}"${f.sel ? `; ${t.where}: ${one(f.sel)}` : ''}`);
  }
  if (india) lines.push('', t.india);
  lines.push('', t.ask, '', t.thanks);
  if (one(name)) lines.push(one(name));
  return { subject: t.subject(site || (code === 'hi' ? 'आपकी वेबसाइट' : 'your website')), body: lines.join('\n') };
}

/** A mailto: link that stays short enough for mail apps to accept. */
export function mailtoFor({ subject, body }) {
  let text = body;
  const make = () => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  while (make().length > 1950 && text.length > 200) text = `${text.slice(0, Math.floor(text.length * 0.9)).trimEnd()}…`;
  return make();
}
