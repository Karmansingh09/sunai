import { listen, groupIssues, toMarkdown, RULES, phrase, LANGS } from './lib/engine.js';
import { parseCommand } from './lib/commands.js';
import { SAMPLES, withFileNames } from './lib/samples.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Build an element. Text always goes in through textContent. */
function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid) node.append(kid);
  return node;
}

const KIND_LABEL = {
  page: 'page', text: 'text', heading: 'heading', link: 'link', button: 'button', field: 'field', image: 'image',
  frame: 'frame', media: 'media', landmark: 'region', list: 'list', table: 'table', fake: 'text',
};
const worst = (flags) => (flags.some((f) => RULES[f].sev === 'blocker') ? 'blocker' : flags.some((f) => RULES[f].sev === 'serious') ? 'serious' : flags.length ? 'minor' : '');

// ───────────────────────────── state ─────────────────────────────

const state = {
  result: null,
  source: '',
  sampleId: null,
  mode: 'all',
  order: [],     // item indexes for the current mode
  pos: -1,       // position within order
  playing: false,
  rate: 1,
  lang: 'en',    // language of the reader's own words
  muted: false,  // the visitor's own screen reader does the talking
  voice: null,
  silent: false, // no speech available on this device
  token: 0,      // cancels stale speech callbacks
};

// ───────────────────────────── speech ────────────────────────────

const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;

function pickVoice() {
  if (!synth) return null;
  const voices = synth.getVoices();
  for (const code of LANGS[state.lang].voice) {
    const v = voices.find((x) => x.lang?.replace('_', '-').toLowerCase().startsWith(code.toLowerCase()));
    if (v) return v;
  }
  return null;
}

function settleVoice() {
  state.voice = pickVoice();
  state.silent = !state.voice;
  const anyVoice = synth && synth.getVoices().length > 0;
  $('#voice-note').textContent = !state.silent ? ''
    : anyVoice
      ? `This device has no ${LANGS[state.lang].label} voice, so the reading is shown as moving text with tones. Chrome on a computer and most Android phones include one.`
      : 'This browser has no speech voice installed, so the reading is shown as moving text with tones. Try Chrome or Edge on Windows, macOS or Android to hear it.';
}

function initVoices() {
  if (!synth) { state.silent = true; settleVoice(); return; }
  settleVoice();
  synth.addEventListener?.('voiceschanged', settleVoice);
  setTimeout(settleVoice, 1200);
}

/** The words for an item in the reader's current language. */
const words = (it) => phrase(it, state.lang);

/** How the words are sent to the voice: file names are spelled so they are heard as they would be. */
const forVoice = (say) => (state.lang === 'en' ? say.replace(/_/g, ' underscore ').replace(/\.(png|jpe?g|gif|webp|svg|php|html?)\b/gi, ' dot $1') : say);

function speak(text, done) {
  const token = ++state.token;
  let finished = false;
  const finish = () => { if (finished || token !== state.token) return; finished = true; clearTimeout(guard); done(); };
  const estimate = (600 + text.length * 62) / state.rate;
  let guard;
  if (state.muted) { // hand the words to the visitor's own screen reader
    $('#live').textContent = text;
    guard = setTimeout(finish, Math.max(1400, estimate * 1.6));
    return;
  }
  if (state.silent || !synth) { guard = setTimeout(finish, Math.max(650, estimate)); return; }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(forVoice(text));
  u.voice = state.voice; u.lang = state.voice?.lang || state.lang; u.rate = state.rate;
  u.onend = finish; u.onerror = finish;
  guard = setTimeout(finish, estimate * 2.2 + 2500); // some browsers never fire "end"
  synth.speak(u);
}

function hush() {
  state.token += 1;
  synth?.cancel();
}

// ───────────────────────────── sound cues ────────────────────────
// Short tones before each item, as real screen readers use: a soft tick for
// something that reads fine, a falling pair for something that does not.
// They also give the reading a pulse on devices with no speech voice.

let audio = null;
function cue(sev) {
  if (state.muted) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t0 = audio.currentTime;
    const tones = sev === 'blocker' ? [[330, 0, .09], [196, .1, .16]] : sev === 'serious' ? [[294, 0, .12]] : [[880, 0, .035]];
    for (const [freq, at, len] of tones) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = sev ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t0 + at);
      gain.gain.linearRampToValueAtTime(sev ? .09 : .03, t0 + at + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, t0 + at + len);
      osc.connect(gain).connect(audio.destination);
      osc.start(t0 + at); osc.stop(t0 + at + len + .02);
    }
  } catch { /* no audio on this device */ }
}

// ───────────────────────────── waves ─────────────────────────────

function buildWave(node, bars) {
  node.replaceChildren(...Array.from({ length: bars }, (_, k) => {
    const b = el('i');
    b.style.setProperty('--k', k);
    b.style.setProperty('--h', `${22 + Math.round(Math.abs(Math.sin(k * 1.7)) * 70)}%`);
    return b;
  }));
}

// ───────────────────────────── loading a page ────────────────────

// Inline handlers (onclick="…") are never run here. Renaming them before parsing
// keeps the browser from even considering them, and the engine still sees them.
const parse = (html) => new DOMParser().parseFromString(html.replace(/(\s)on([a-z]+)(\s*=)/gi, '$1data-on-$2$3'), 'text/html');

function sanitiseForPreview(doc) {
  for (const n of doc.querySelectorAll('script, base, link, meta[http-equiv], object, embed')) n.remove();
  for (const n of doc.querySelectorAll('*')) {
    for (const a of [...n.attributes]) {
      if (/^on/i.test(a.name)) n.removeAttribute(a.name);
      if (/^(href|src|action|formaction|xlink:href)$/i.test(a.name) && /^\s*javascript:/i.test(a.value)) n.removeAttribute(a.name);
    }
  }
  for (const n of doc.querySelectorAll('iframe, video, audio, source')) { n.removeAttribute('src'); n.removeAttribute('srcdoc'); n.removeAttribute('autoplay'); }
  const style = doc.createElement('style');
  style.textContent = '[data-sunai-on]{outline:3px solid #f0a92b !important;outline-offset:3px !important;box-shadow:0 0 0 7px rgba(240,169,43,.28) !important;border-radius:3px;scroll-margin:80px}'
    + 'html{scroll-behavior:smooth}';
  (doc.head || doc.documentElement).append(style);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

function load(html, { sampleId = null, source = 'pasted HTML', autoplay = false, css = '', announce = true } = {}) {
  stop();
  const doc = parse(html);
  const result = sampleId ? withFileNames(doc, listen) : listen(doc);
  if (css) { const sheet = doc.createElement('style'); sheet.textContent = css; (doc.head || doc.documentElement).append(sheet); }
  state.result = result;
  state.source = source;
  state.sampleId = sampleId;
  $('#preview').srcdoc = sanitiseForPreview(doc);
  setCurtain(true);
  $$('#samples .chip').forEach((c) => { const on = c.dataset.id === sampleId; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
  setMode('all', { keepPlaying: false });
  renderVerdict();
  renderIssues();
  $('#now-line').textContent = result.items.length > 1 ? 'Ready. Press play.' : 'This page has nothing to read.';
  $('#now-meta').textContent = `${result.items.length} things to read · ${result.tabOrder.length} stops for the Tab key`;
  $('#heard-cmd').textContent = '';
  if (autoplay) play();
  else if (announce) $('#live').textContent = ui().loaded(source.replace(/^sample: /, ''), result.items.length);
}

// ───────────────────────────── transcript ────────────────────────

function orderFor(mode) {
  const { items, tabOrder } = state.result;
  if (mode === 'tab') return tabOrder.slice();
  if (mode === 'headings') return items.filter((it) => it.kind === 'heading').map((it) => it.i);
  return items.map((it) => it.i);
}

function setMode(mode, { keepPlaying = false } = {}) {
  if (!keepPlaying) stop();
  state.mode = mode;
  $$('.mode').forEach((b) => { const on = b.dataset.mode === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  if (!state.result) return;
  state.order = orderFor(mode);
  state.pos = -1;
  renderTape();
}

function renderTape() {
  const { items } = state.result;
  const tape = $('#tape');
  const rows = state.order.map((i, n) => {
    const it = items[i];
    const sev = worst(it.flags);
    return el('li', { class: `line${sev ? ` is-${sev}` : ''}`, 'data-pos': n },
      el('button', { type: 'button', class: 'line-btn', onclick: () => jump(n, true) },
        el('span', { class: 'line-no', text: String(n + 1).padStart(2, '0'), 'aria-hidden': 'true' }),
        el('span', { class: 'line-kind', text: KIND_LABEL[it.kind] }),
        el('span', { class: 'line-say', text: words(it), lang: state.lang }),
        sev ? el('span', { class: 'line-flag', text: it.flags.map((f) => RULES[f].title).join(' · ') }) : null));
  });

  // In Tab mode, show what the keyboard never reaches.
  if (state.mode === 'tab') {
    const ghosts = items.filter((it) => it.flags.includes('fake-button') || it.flags.includes('no-keyboard'));
    for (const it of ghosts) {
      rows.push(el('li', { class: 'line is-ghost' },
        el('span', { class: 'line-btn' },
          el('span', { class: 'line-no', text: '✕', 'aria-hidden': 'true' }),
          el('span', { class: 'line-kind', text: 'skipped' }),
          el('span', { class: 'line-say', text: it.name || it.say }),
          el('span', { class: 'line-flag', text: 'The Tab key never stops here' }))));
    }
  }
  tape.replaceChildren(...rows);
  rows.forEach((r, k) => r.style.setProperty('--d', `${Math.min(k, 14) * 22}ms`));

  const empty = $('#tape-empty');
  empty.hidden = state.order.length > 0;
  if (!state.order.length) {
    empty.textContent = state.mode === 'headings'
      ? 'No headings at all. A screen reader user cannot skim this page; they have to listen to all of it.'
      : state.mode === 'tab' ? 'Nothing on this page can be reached with the keyboard.' : 'Nothing to read.';
  }
  updateProgress();
}

function updateProgress() {
  const total = state.order.length;
  $('#progress').textContent = total ? `${Math.max(0, state.pos + 1)} / ${total}` : '';
}

// ───────────────────────────── playback ──────────────────────────

function setPlaying(on) {
  state.playing = on;
  $('#play').classList.toggle('is-playing', on);
  $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('#wave').classList.toggle('is-live', on);
  document.body.classList.toggle('is-speaking', on);
}

function show(n) {
  state.pos = n;
  const it = state.result.items[state.order[n]];
  $$('#tape .line.is-now').forEach((r) => r.classList.remove('is-now'));
  const row = $(`#tape .line[data-pos="${n}"]`);
  if (row) {
    row.classList.add('is-now', 'is-heard');
    const tape = $('#tape');
    const top = row.offsetTop - tape.clientHeight / 2 + row.clientHeight / 2;
    tape.scrollTo({ top, behavior: reduce ? 'auto' : 'smooth' });
  }
  const line = $('#now-line');
  line.textContent = `“${words(it)}”`;
  line.lang = state.lang;
  line.classList.remove('is-pop'); void line.offsetWidth; line.classList.add('is-pop');
  const sev = worst(it.flags);
  line.dataset.sev = sev;
  $('#now-meta').textContent = sev ? it.flags.map((f) => RULES[f].title).join(' · ') : KIND_LABEL[it.kind];
  $('#now-meta').dataset.sev = sev;
  pointAt(it.i);
  updateProgress();
  return it;
}

function pointAt(i) {
  const frame = $('#preview');
  const doc = frame.contentDocument;
  if (!doc) return;
  for (const n of doc.querySelectorAll('[data-sunai-on]')) n.removeAttribute('data-sunai-on');
  const target = doc.querySelector(`[data-sunai~="${i}"]`);
  if (!target) return;
  target.setAttribute('data-sunai-on', '');
  const r = target.getBoundingClientRect();
  const win = frame.contentWindow;
  if (win && (r.top < 40 || r.bottom > frame.clientHeight - 40)) {
    win.scrollTo({ top: win.scrollY + r.top - frame.clientHeight / 2 + r.height / 2, behavior: reduce ? 'auto' : 'smooth' });
  }
}

function sayCurrent() {
  const it = show(state.pos);
  cue(worst(it.flags) === 'minor' ? '' : worst(it.flags));
  speak(words(it), () => {
    if (!state.playing) return;
    if (state.pos >= state.order.length - 1) { finishRun(); return; }
    state.pos += 1;
    sayCurrent();
  });
}

function play() {
  if (!state.result || !state.order.length) return;
  if (state.pos >= state.order.length - 1) state.pos = -1;
  if (state.pos < 0) state.pos = 0;
  setPlaying(true);
  sayCurrent();
}

function stop() {
  hush();
  setPlaying(false);
}

function finishRun() {
  setPlaying(false);
  const { stats } = state.result;
  const line = `${ui().end[state.mode]} ${state.mode === 'all' ? ui().summary(stats) : ''}`.trim();
  $('#now-line').textContent = ui().end[state.mode];
  $('#now-line').dataset.sev = '';
  $('#now-meta').textContent = `${stats.clear} of ${stats.controls} controls made sense`;
  $('#now-meta').dataset.sev = '';
  $('#live').textContent = line;
  if (!state.muted) speak(line, () => {});
  if (!reduce) $('#verdict').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function jump(n, andPlay = false) {
  if (!state.result || !state.order.length) return;
  const was = state.playing;
  hush();
  state.pos = Math.max(0, Math.min(state.order.length - 1, n));
  if (andPlay || was) { setPlaying(true); sayCurrent(); } else {
    const it = show(state.pos);
    cue(worst(it.flags) === 'minor' ? '' : worst(it.flags));
    speak(words(it), () => {});
  }
}

// ───────────────────────────── spoken interface ──────────────────
// What Sunai itself says (not the page): help, the verdict, replies to commands.

const SAY = {
  en: {
    summary: (st) => `${st.clear} of ${st.controls} links, buttons, fields and pictures made sense. ${st.bySeverity.blocker} blockers. ${st.unreachable} controls the keyboard cannot reach. ${st.headings} headings.`,
    end: { all: 'That was the whole page.', tab: 'That is everything the keyboard can reach.', headings: 'Those are all the headings.' },
    none: { all: 'Nothing to read.', tab: 'Nothing on this page can be reached with the keyboard.', headings: 'This page has no headings.' },
    loaded: (name, n) => `Loaded ${name}. ${n} things to read. Press Space to play.`,
    help: 'Sunai help. Press Space to play or pause. Left and right arrows move one item. R repeats. E reads everything, T reads only what the Tab key reaches, H reads the headings. S turns the screen on or off. Plus and minus change the speed. 1, 2 and 3 open the sample pages. L changes the reader language. V listens for a spoken command, such as read this, stop, next, headings, or summary. Press question mark to hear this again.',
    listening: 'Listening', notHeard: 'I did not catch a command. Say help to hear what you can say.', noMic: 'Voice commands are not available in this browser. The keyboard does everything: press question mark for help.',
    cannot: 'I only read pages aloud. This is a safe copy for listening, so I cannot fill in or submit it.',
    lang: 'Reader language: English.', speed: (label) => `Speed: ${label}.`, screen: { on: 'Screen on.', off: 'Screen off.' },
    mode: { all: 'Reading everything.', tab: 'Tab key only.', headings: 'Headings only.' },
    muteOn: 'Sunai’s voice is off. Each line is sent to your screen reader instead.', muteOff: 'Sunai’s voice is on.',
  },
  hi: {
    summary: (st) => `${st.controls} में से ${st.clear} लिंक, बटन, फ़ील्ड और चित्र समझ में आए। ${st.bySeverity.blocker} गंभीर रुकावटें। ${st.unreachable} नियंत्रण कीबोर्ड से नहीं पहुँचते। ${st.headings} शीर्षक।`,
    end: { all: 'पूरा पेज यही था।', tab: 'कीबोर्ड बस यहीं तक पहुँचता है।', headings: 'सारे शीर्षक यही हैं।' },
    none: { all: 'पढ़ने के लिए कुछ नहीं है।', tab: 'इस पेज पर कीबोर्ड से कुछ भी नहीं पहुँचता।', headings: 'इस पेज पर कोई शीर्षक नहीं है।' },
    loaded: (name, n) => `${name} खुल गया। पढ़ने के लिए ${n} चीज़ें हैं। चलाने के लिए स्पेस दबाएँ।`,
    help: 'सुनाई सहायता। चलाने या रोकने के लिए स्पेस दबाएँ। बाएँ और दाएँ तीर से एक चीज़ आगे या पीछे जाएँ। आर से दोहराएँ। ई से सब कुछ, टी से केवल टैब कुंजी वाली चीज़ें, एच से शीर्षक सुनें। एस से स्क्रीन चालू या बंद करें। प्लस और माइनस से गति बदलें। एक, दो, तीन से नमूना पेज खोलें। एल से भाषा बदलें। वी दबाकर बोलें: पढ़ो, रुको, अगला, शीर्षक, या नतीजा। यह दोबारा सुनने के लिए प्रश्नचिह्न दबाएँ।',
    listening: 'सुन रहा हूँ', notHeard: 'कोई आदेश समझ नहीं आया। क्या बोल सकते हैं, यह जानने के लिए मदद बोलें।', noMic: 'इस ब्राउज़र में बोलकर आदेश देना उपलब्ध नहीं है। कीबोर्ड से सब कुछ हो सकता है।',
    cannot: 'मैं केवल पेज पढ़कर सुनाता हूँ। यह सुनने के लिए एक सुरक्षित प्रति है, इसलिए मैं इसे भर या भेज नहीं सकता।',
    lang: 'पढ़ने की भाषा: हिन्दी।', speed: (label) => `गति: ${label}।`, screen: { on: 'स्क्रीन चालू।', off: 'स्क्रीन बंद।' },
    mode: { all: 'सब कुछ पढ़ रहा हूँ।', tab: 'केवल टैब कुंजी।', headings: 'केवल शीर्षक।' },
    muteOn: 'सुनाई की आवाज़ बंद है। हर पंक्ति आपके स्क्रीन रीडर को भेजी जाएगी।', muteOff: 'सुनाई की आवाज़ चालू है।',
  },
  es: {
    summary: (st) => `${st.clear} de ${st.controls} enlaces, botones, campos e imágenes se entendieron. ${st.bySeverity.blocker} bloqueos. ${st.unreachable} controles a los que el teclado no llega. ${st.headings} encabezados.`,
    end: { all: 'Esa era toda la página.', tab: 'Eso es todo lo que alcanza el teclado.', headings: 'Esos son todos los encabezados.' },
    none: { all: 'No hay nada que leer.', tab: 'Nada en esta página se alcanza con el teclado.', headings: 'Esta página no tiene encabezados.' },
    loaded: (name, n) => `Se cargó ${name}. ${n} cosas para leer. Pulsa Espacio para reproducir.`,
    help: 'Ayuda de Sunai. Pulsa Espacio para reproducir o pausar. Las flechas izquierda y derecha avanzan un elemento. R repite. E lee todo, T lee solo lo que alcanza la tecla Tab, H lee los encabezados. S enciende o apaga la pantalla. Más y menos cambian la velocidad. 1, 2 y 3 abren las páginas de ejemplo. L cambia el idioma del lector. V escucha una orden hablada, como lee, para, siguiente, encabezados o resumen. Pulsa el signo de interrogación para oír esto otra vez.',
    listening: 'Escuchando', notHeard: 'No entendí ninguna orden. Di ayuda para oír lo que puedes decir.', noMic: 'Las órdenes de voz no están disponibles en este navegador. El teclado lo hace todo.',
    cannot: 'Solo leo páginas en voz alta. Esta es una copia segura para escuchar, así que no puedo rellenarla ni enviarla.',
    lang: 'Idioma del lector: español.', speed: (label) => `Velocidad: ${label}.`, screen: { on: 'Pantalla encendida.', off: 'Pantalla apagada.' },
    mode: { all: 'Leyendo todo.', tab: 'Solo la tecla Tab.', headings: 'Solo encabezados.' },
    muteOn: 'La voz de Sunai está apagada. Cada línea se envía a tu lector de pantalla.', muteOff: 'La voz de Sunai está encendida.',
  },
};
const ui = () => SAY[state.lang] || SAY.en;

/** Say something as Sunai itself, and show it under the player. */
function tell(text, then = () => {}) {
  hush();
  setPlaying(false);
  $('#heard-cmd').textContent = text;
  $('#live').textContent = text;
  if (state.muted) { then(); return; }
  speak(text, then);
}

function setLang(code) {
  state.lang = LANGS[code] ? code : 'en';
  $('#lang').value = state.lang;
  settleVoice();
  if (state.result) { const pos = state.pos; renderTape(); state.pos = pos; if (pos >= 0) show(pos); renderIssues(); }
}

function nudgeSpeed(dir) {
  const sel = $('#rate');
  sel.selectedIndex = Math.max(0, Math.min(sel.options.length - 1, sel.selectedIndex + dir));
  state.rate = Number(sel.value);
  return sel.options[sel.selectedIndex].textContent;
}

function loadSample(id, autoplay = true) {
  const s = SAMPLES.find((x) => x.id === id);
  if (!s) return;
  load(s.html, { sampleId: s.id, source: `sample: ${s.name}`, autoplay });
}

/** Carry out one command, from the keyboard or from speech. */
function run(command) {
  if (!command) { tell(ui().notHeard); return; }
  const { cmd, arg } = command;
  if (cmd === 'stop') stop();
  else if (cmd === 'play') play();
  else if (cmd === 'next') jump(state.pos + 1);
  else if (cmd === 'prev') jump(state.pos - 1);
  else if (cmd === 'repeat') jump(Math.max(0, state.pos));
  else if (cmd === 'restart') { stop(); state.pos = -1; play(); }
  else if (cmd === 'mode') { setMode(arg); tell(state.order.length ? ui().mode[arg] : ui().none[arg], () => { if (state.order.length) play(); }); }
  else if (cmd === 'screen') { setCurtain(arg === 'off'); tell(ui().screen[arg]); }
  else if (cmd === 'speed') { const label = nudgeSpeed(arg); const was = state.playing; tell(ui().speed(label), () => { if (was) play(); }); }
  else if (cmd === 'summary') { if (state.result) tell(ui().summary(state.result.stats)); }
  else if (cmd === 'open') loadSample(arg);
  else if (cmd === 'lang') { setLang(arg); tell(ui().lang); }
  else if (cmd === 'help') tell(ui().help);
  else if (cmd === 'cannot') tell(ui().cannot);
}

// ───────────────────────────── voice commands ────────────────────

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = null;

function listenForCommand() {
  if (listening) { listening.abort(); return; }
  if (!Recognition) { tell(ui().noMic); return; }
  const wasPlaying = state.playing;
  stop(); // so Sunai does not hear itself
  const rec = new Recognition();
  rec.lang = { en: 'en-IN', hi: 'hi-IN', es: 'es-ES' }[state.lang];
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  let handled = false;
  const mic = $('#mic');
  rec.onstart = () => { mic.setAttribute('aria-pressed', 'true'); $('#mic-label').textContent = `${ui().listening}…`; cue(''); };
  rec.onresult = (e) => {
    handled = true;
    const heard = [...e.results[0]].map((alt) => alt.transcript);
    const command = heard.map(parseCommand).find(Boolean) || null;
    $('#heard-cmd').textContent = `“${heard[0]}”`;
    run(command);
  };
  rec.onerror = (e) => {
    handled = true;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') tell('The microphone is blocked for this site. Allow it in the address bar, or use the keyboard.');
    else if (e.error !== 'aborted') tell(ui().notHeard, () => { if (wasPlaying) play(); });
  };
  rec.onend = () => {
    listening = null;
    mic.setAttribute('aria-pressed', 'false');
    $('#mic-label').textContent = 'Voice command';
    if (!handled && wasPlaying) play();
  };
  listening = rec;
  try { rec.start(); } catch { listening = null; tell(ui().noMic); }
}

// ───────────────────────────── curtain ───────────────────────────

function setCurtain(closed) {
  $('#stage').classList.toggle('is-dark', closed);
  const btn = $('#curtain-btn');
  btn.setAttribute('aria-pressed', String(closed));
  btn.textContent = closed ? 'Screen off' : 'Screen on';
  $('#curtain-open').tabIndex = closed ? 0 : -1;
}

// ───────────────────────────── verdict ───────────────────────────

function countTo(node, value) {
  if (reduce || value === 0) { node.textContent = String(value); return; }
  const start = performance.now();
  const dur = 700;
  const step = (now) => {
    const t = Math.min(1, (now - start) / dur);
    node.textContent = String(Math.round(value * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderVerdict() {
  const { stats } = state.result;
  const box = $('#verdict');
  box.hidden = false;
  const ratio = stats.controls ? stats.clear / stats.controls : 1;
  box.dataset.tone = stats.bySeverity.blocker ? 'bad' : ratio < 1 || stats.bySeverity.serious ? 'mid' : 'good';
  countTo($('#v-clear'), stats.clear);
  countTo($('#v-controls'), stats.controls);
  countTo($('#v-unreach'), stats.unreachable);
  countTo($('#v-headings'), stats.headings);
  countTo($('#v-blockers'), stats.bySeverity.blocker);
  $('#v-line').textContent = stats.total === 0
    ? 'Sunai heard nothing wrong. Every control says what it is, and the page can be skimmed by its headings.'
    : stats.bySeverity.blocker
      ? `${stats.bySeverity.blocker} thing${stats.bySeverity.blocker === 1 ? '' : 's'} on this page cannot be used at all without sight or a mouse.`
      : 'The page can be used by ear, with some friction.';

  const next = $('#v-next');
  const pair = state.sampleId === 'rail-broken' ? ['rail-fixed', 'Now hear the same form, repaired'] : state.sampleId === 'rail-fixed' ? ['rail-broken', 'Hear the broken version again'] : null;
  next.hidden = !pair;
  if (pair) { next.textContent = pair[1]; next.dataset.go = pair[0]; }
}

// ───────────────────────────── issues ────────────────────────────

function renderIssues() {
  const groups = groupIssues(state.result.issues);
  const { items } = state.result;
  $('#problems-empty').hidden = true;
  $('#copy-md').disabled = false;
  $('#save-md').disabled = false;
  if (!groups.length) {
    $('#issues').replaceChildren(el('p', { class: 'all-clear', text: 'Nothing to fix. This page can be used by ear.' }));
    return;
  }
  const cards = groups.map((g, k) => {
    const heard = g.hits.filter((h) => h.item !== null).slice(0, 6).map((h) =>
      el('li', {}, el('button', { type: 'button', class: 'heard-btn', onclick: () => goToItem(h.item) },
        el('span', { class: 'heard-quote', text: `“${words(items[h.item])}”` }),
        el('span', { class: 'heard-go', text: 'hear it' }))));
    const more = g.hits.length - heard.length;
    const card = el('article', { class: `issue is-${g.sev}` },
      el('header', { class: 'issue-head' },
        el('span', { class: 'sev', text: g.sev }),
        el('h3', { text: g.title }),
        el('span', { class: 'count', text: `× ${g.hits.length}` })),
      el('p', { class: 'issue-why', text: g.why }),
      heard.length ? el('ul', { class: 'issue-heard' }, heard, more > 0 ? el('li', { class: 'fine', text: `and ${more} more` }) : null) : null,
      el('div', { class: 'issue-fix' },
        el('span', { class: 'fix-label', text: 'Fix' }),
        el('pre', {}, el('code', { text: g.fix }))),
      el('p', { class: 'issue-ref', text: `WCAG ${g.wcag}` }));
    card.style.setProperty('--d', `${Math.min(k, 8) * 60}ms`);
    return card;
  });
  $('#issues').replaceChildren(...cards);
}

function goToItem(i) {
  if (state.mode !== 'all') setMode('all');
  $('#listen').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  setCurtain(false);
  jump(state.order.indexOf(i), false);
}

// ───────────────────────────── hero ──────────────────────────────

function runHero() {
  buildWave($('#hero-wave'), 28);
  const doc = parse(SAMPLES[0].html);
  const lines = withFileNames(doc, listen).items.filter((it) => it.kind !== 'text' && it.kind !== 'page').map((it) => it.say).slice(0, 14);
  const line = $('#hero-line');
  const log = $('#hero-log');
  if (reduce) { line.textContent = `“${lines[5]}”`; log.replaceChildren(...lines.slice(0, 6).map((t) => el('li', { text: t }))); return; }
  let k = 0;
  const tick = () => {
    const text = lines[k % lines.length];
    if (k % lines.length === 0) log.replaceChildren();
    line.textContent = '';
    let c = 0;
    const type = () => {
      line.textContent = `“${text.slice(0, ++c)}${c < text.length ? '' : '”'}`;
      if (c < text.length) setTimeout(type, 26);
      else {
        log.prepend(el('li', { text }));
        while (log.children.length > 5) log.lastChild.remove();
        k += 1;
        setTimeout(tick, 900);
      }
    };
    type();
  };
  setTimeout(tick, 600);
}

// ───────────────────────────── wiring ────────────────────────────

function init() {
  initVoices();
  buildWave($('#wave'), 40);
  runHero();

  $('#samples').replaceChildren(...SAMPLES.map((s) =>
    el('button', { type: 'button', class: `chip is-${s.tone}`, 'data-id': s.id, 'aria-pressed': 'false', onclick: () => load(s.html, { sampleId: s.id, source: `sample: ${s.name}`, autoplay: true }) },
      el('span', { class: 'chip-name', text: s.name }),
      el('span', { class: 'chip-note', text: s.note }))));

  $('#hero-play').addEventListener('click', () => {
    $('#listen').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    load(SAMPLES[0].html, { sampleId: SAMPLES[0].id, source: `sample: ${SAMPLES[0].name}`, autoplay: true });
  });

  $('#play').addEventListener('click', () => (state.playing ? stop() : play()));
  $('#prev').addEventListener('click', () => jump(state.pos - 1));
  $('#next').addEventListener('click', () => jump(state.pos + 1));
  $('#rate').addEventListener('change', (e) => { state.rate = Number(e.target.value); if (state.playing) jump(state.pos, true); });
  $$('.mode').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  $('#curtain-btn').addEventListener('click', () => setCurtain(!$('#stage').classList.contains('is-dark')));
  $('#curtain-open').addEventListener('click', () => setCurtain(false));
  $('#v-next').addEventListener('click', (e) => {
    const s = SAMPLES.find((x) => x.id === e.currentTarget.dataset.go);
    $('#listen').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    load(s.html, { sampleId: s.id, source: `sample: ${s.name}`, autoplay: true });
  });

  // Your own page.
  const own = $('#own');
  const openOwn = (open) => { own.hidden = !open; $('#own-toggle').setAttribute('aria-expanded', String(open)); $('#own-toggle').classList.toggle('is-on', open); };
  $('#own-toggle').addEventListener('click', () => { openOwn(own.hidden); if (!own.hidden) $('#own-html').focus(); });
  if (location.hash === '#own') openOwn(true);
  addEventListener('hashchange', () => { if (location.hash === '#own') { openOwn(true); $('#own-html').focus(); } });
  const runOwn = (html, source) => {
    if (!html.trim()) { $('#own-status').textContent = 'Paste some HTML first.'; return; }
    if (html.length > 3_000_000) { $('#own-status').textContent = 'That page is over 3 MB. Paste a smaller part of it.'; return; }
    $('#own-status').textContent = '';
    load(html, { source });
    $('.deck').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };
  $('#own-run').addEventListener('click', () => runOwn($('#own-html').value, 'pasted HTML'));
  $('#own-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    $('#own-html').value = text.slice(0, 200_000);
    runOwn(text, `file: ${file.name}`);
  });

  // Bookmarklet: run on any site, it opens Sunai and hands over that page's
  // current HTML (and the style rules it is allowed to read) tab to tab.
  const home = location.origin + location.pathname;
  const marklet = `(()=>{const u=${JSON.stringify(home)},w=open(u+'?from=page#listen');if(!w){alert('Allow pop-ups for this site, then click again.');return}let c='';for(const s of document.styleSheets){try{for(const r of s.cssRules){c+=r.cssText+'\\n';if(c.length>4e5)break}}catch(e){}}const h='<!doctype html>'+document.documentElement.outerHTML,f=e=>{if(e.source===w&&e.data==='sunai-ready'){w.postMessage({sunai:h,css:c,url:location.href},new URL(u).origin);removeEventListener('message',f)}};addEventListener('message',f)})()`;
  const link = $('#bookmarklet');
  link.setAttribute('href', `javascript:${encodeURIComponent(marklet)}`);
  link.addEventListener('click', (e) => { e.preventDefault(); $('#marklet-status').textContent = 'Drag it to your bookmarks bar; clicking it here does nothing. Press Ctrl+Shift+B if the bar is hidden.'; });

  if (new URLSearchParams(location.search).get('from') === 'page' && window.opener) {
    let got = false;
    addEventListener('message', (e) => {
      if (got || e.source !== window.opener || typeof e.data?.sunai !== 'string') return;
      got = true;
      const html = e.data.sunai.slice(0, 3_000_000);
      let from = 'another tab';
      try { from = new URL(String(e.data.url)).href.slice(0, 200); } catch { /* keep the default */ }
      load(html, { source: from, css: typeof e.data.css === 'string' ? e.data.css.slice(0, 400_000) : '' });
      $('#now-line').textContent = 'Got the page. Press play.';
      history.replaceState(null, '', `${location.pathname}#listen`);
    });
    let tries = 0;
    const knock = () => { if (got || tries++ > 25) return; try { window.opener.postMessage('sunai-ready', '*'); } catch { /* opener gone */ } setTimeout(knock, 200); };
    knock();
  }

  // Report.
  const report = () => toMarkdown(state.result, state.source);
  $('#copy-md').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try { await navigator.clipboard.writeText(report()); btn.textContent = 'Copied'; } catch { btn.textContent = 'Copy failed'; }
    setTimeout(() => { btn.textContent = 'Copy report'; }, 1600);
  });
  $('#save-md').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([report()], { type: 'text/markdown' }));
    const a = el('a', { href: url, download: 'sunai-report.md' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });

  // Language, voice commands, own screen reader, spoken help.
  $('#lang').addEventListener('change', (e) => { const was = state.playing; setLang(e.target.value); if (was) jump(state.pos, true); });
  $('#mic').addEventListener('click', listenForCommand);
  $('#help-btn').addEventListener('click', () => tell(ui().help));
  const setMuted = (on) => {
    state.muted = on;
    $('#mute').setAttribute('aria-pressed', String(on));
    hush();
    $('#live').textContent = on ? ui().muteOn : ui().muteOff;
    $('#heard-cmd').textContent = on ? ui().muteOn : ui().muteOff;
    if (!on) speak(ui().muteOff, () => {});
  };
  $('#mute').addEventListener('click', () => setMuted(!state.muted));

  // Keyboard: every action has a single key, so the page works without sight
  // or a mouse. Keys are ignored while typing in a field.
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const typing = e.target.closest('input, textarea, select');
    if (typing) return;
    const onControl = e.target.closest('button, a, summary');
    const k = e.key;
    if (k === ' ' || k === 'Enter') { if (onControl) return; e.preventDefault(); state.playing ? stop() : play(); return; }
    const lower = k.toLowerCase();
    const map = {
      arrowright: { cmd: 'next' }, arrowdown: { cmd: 'next' }, arrowleft: { cmd: 'prev' }, arrowup: { cmd: 'prev' },
      k: { cmd: state.playing ? 'stop' : 'play' }, r: { cmd: 'repeat' },
      e: { cmd: 'mode', arg: 'all' }, t: { cmd: 'mode', arg: 'tab' }, h: { cmd: 'mode', arg: 'headings' },
      s: { cmd: 'screen', arg: $('#stage').classList.contains('is-dark') ? 'on' : 'off' },
      '+': { cmd: 'speed', arg: 1 }, '=': { cmd: 'speed', arg: 1 }, '-': { cmd: 'speed', arg: -1 },
      1: { cmd: 'open', arg: SAMPLES[0].id }, 2: { cmd: 'open', arg: SAMPLES[1].id }, 3: { cmd: 'open', arg: SAMPLES[2].id },
      '?': { cmd: 'help' }, '/': { cmd: 'help' },
    };
    if (lower === 'v') { e.preventDefault(); listenForCommand(); return; }
    if (lower === 'm') { e.preventDefault(); setMuted(!state.muted); return; }
    if (lower === 'l') { e.preventDefault(); const codes = Object.keys(LANGS); setLang(codes[(codes.indexOf(state.lang) + 1) % codes.length]); tell(ui().lang); return; }
    if (lower === 'escape') { stop(); return; }
    const command = map[lower];
    if (!command) return;
    if (lower.startsWith('arrow') && e.target.closest('summary, [role="group"]')) return;
    e.preventDefault();
    run(command);
  });

  addEventListener('pagehide', hush);

  // Scroll reveal.
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
  }, { threshold: 0.12 });
  $$('.section-head, .steps li, .limits li, .why, .deck, .picker').forEach((n) => { n.classList.add('reveal'); io.observe(n); });

  // Something on screen before the first click.
  load(SAMPLES[0].html, { sampleId: SAMPLES[0].id, source: `sample: ${SAMPLES[0].name}`, announce: false });
}

init();
