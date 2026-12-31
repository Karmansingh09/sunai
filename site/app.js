import { listen, groupIssues, toMarkdown, RULES, phrase, LANGS } from './lib/engine.js';
import { parseCommand } from './lib/commands.js';
import { SAMPLES, withFileNames } from './lib/samples.js';
import { SYMPTOMS, buildLetter, mailtoFor } from './lib/letter.js';
import { repair, tally, repairBookmark } from './lib/repair.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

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

const isFault = (it) => it.flags.some((f) => RULES[f].sev !== 'minor');
const faultWords = (it) => it.flags.map((f) => RULES[f].title).join('; ');
const SEV_WORD = { blocker: 'Blocks the task', serious: 'Serious', minor: 'Minor' };

// ───────────────────────────── state ─────────────────────────────

const state = {
  result: null,
  html: '',       // the page as it was given, before any repair
  css: '',
  fixed: null,    // what the repair changed, or null if it has not run
  before: null,   // stats before the repair
  fixedHtml: '',
  source: '',
  sampleId: null,
  mode: 'all',
  order: [],      // item indexes for the current mode
  pos: -1,
  playing: false,
  rate: 1,
  lang: 'en',     // language of the reader's own words
  voice: null,
  silent: false,  // no speech voice on this device
  keys: false,    // single-key shortcuts, opt-in
  dark: false,    // the whole screen is off
  darkDone: false,
  showWords: false,
  token: 0,       // cancels stale speech callbacks
};

// ───────────────────────────── speech ────────────────────────────

const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;

function pickVoice() {
  if (!synth) return null;
  const voices = synth.getVoices();
  for (const code of LANGS[state.lang].voice) {
    const match = voices.filter((x) => x.lang?.replace('_', '-').toLowerCase().startsWith(code.toLowerCase()));
    if (match.length) return match.find((v) => v.localService) || match[0];
  }
  return null;
}

function settleVoice() {
  state.voice = pickVoice();
  state.silent = !state.voice;
  const anyVoice = synth && synth.getVoices().length > 0;
  $('#voice-note').textContent = !state.silent ? ''
    : anyVoice
      ? `This device has no ${LANGS[state.lang].label} voice, so the words are shown instead of spoken, with tones.`
      : 'This device has no speech voice, so the words are shown instead of spoken, with tones. Chrome or Edge on Windows, macOS and Android have one.';
}

function initVoices() {
  if (!synth) { state.silent = true; settleVoice(); return; }
  settleVoice();
  synth.addEventListener?.('voiceschanged', settleVoice);
  setTimeout(settleVoice, 1200);
}

const words = (it) => phrase(it, state.lang);

/** File names are spelled out so they are heard the way a reader says them. */
const forVoice = (say) => (state.lang === 'en' ? say.replace(/_/g, ' underscore ').replace(/\.(png|jpe?g|gif|webp|svg|php|html?)\b/gi, ' dot $1') : say);

/** Long passages are spoken a sentence at a time; some voices cut off otherwise. */
const chunks = (text) => (text.length <= 160 ? [text] : (text.match(/[^.!?।]+[.!?।]*\s*/g) || [text]).map((c) => c.trim()).filter(Boolean));

function speak(text, done = () => {}) {
  const token = ++state.token;
  const parts = chunks(text);
  let k = 0;
  let guard;
  const finish = () => { if (token !== state.token) return; clearTimeout(guard); done(); };
  const estimate = (part) => (600 + part.length * 62) / state.rate;
  const nextPart = () => {
    if (token !== state.token) return;
    if (k >= parts.length) { finish(); return; }
    const part = parts[k++];
    let ended = false;
    const end = () => { if (ended || token !== state.token) return; ended = true; clearTimeout(guard); nextPart(); };
    if (state.silent || !synth) { guard = setTimeout(end, Math.max(650, estimate(part))); return; }
    const u = new SpeechSynthesisUtterance(forVoice(part));
    u.voice = state.voice; u.lang = state.voice?.lang || state.lang; u.rate = state.rate;
    u.onend = end; u.onerror = end;
    guard = setTimeout(end, estimate(part) * 2.2 + 2500); // some browsers never fire "end"
    synth.speak(u);
  };
  synth?.cancel();
  nextPart();
}

function hush() {
  state.token += 1;
  synth?.cancel();
}

// Short tones before each item, as real screen readers use: a tick when it
// reads fine, a falling tone when it does not.
let audio = null;
function cue(sev) {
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
const cueFor = (it) => cue(it.flags.some((f) => RULES[f].sev === 'blocker') ? 'blocker' : isFault(it) ? 'serious' : '');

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
  const head = doc.head || doc.documentElement;
  const ref = doc.createElement('meta');
  ref.setAttribute('name', 'referrer'); ref.setAttribute('content', 'no-referrer');
  head.prepend(ref);
  const style = doc.createElement('style');
  style.textContent = '[data-sunai-fixed]{outline:3px dashed #0a7a3c !important;outline-offset:2px !important}[data-sunai-on]{outline:4px solid #0c0c0b !important;outline-offset:3px !important;box-shadow:0 0 0 9px #ffd21f !important;scroll-margin:80px}';
  head.append(style);
  return `<!doctype html>${doc.documentElement.outerHTML}`;
}

function load(html, { sampleId = null, source = 'pasted HTML', css = '', fix = false } = {}) {
  stop();
  const doc = parse(html);
  let changes = null;
  let fixedHtml = '';
  const run = (d) => {
    if (fix) {
      changes = repair(d);
      fixedHtml = `<!doctype html>\n${d.documentElement.outerHTML}`.replace(/(\s)data-on-([a-z]+)(\s*=)/g, '$1on$2$3').replace(/\sdata-sunai-fixed="[^"]*"/g, '');
    }
    return listen(d);
  };
  const result = sampleId ? withFileNames(doc, run) : run(doc);
  if (fix) { const plain = parse(html); state.before = (sampleId ? withFileNames(plain, listen) : listen(plain)).stats; } else state.before = null;
  mission.note = '';
  if ($('#v-mission')) $('#v-mission').hidden = true;
  state.html = html;
  state.css = css;
  state.fixed = changes;
  state.fixedHtml = fixedHtml;
  if (css) { const sheet = doc.createElement('style'); sheet.textContent = css; (doc.head || doc.documentElement).append(sheet); }
  state.result = result;
  state.source = source;
  state.sampleId = sampleId;
  $('#preview').srcdoc = sanitiseForPreview(doc);
  setCover(!fix);
  $$('#samples .text-btn').forEach((c) => { const on = c.dataset.id === sampleId; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
  setMode('all');
  renderVerdict();
  renderIssues();
  $('#now-line').textContent = result.items.length <= 1 ? 'This page has nothing to read.' : fix ? 'Repaired. Press play to hear the difference.' : 'Ready. Press play, or turn the lights off.';
  $('#now-line').dataset.fault = '';
  $('#now-meta').textContent = `${result.items.length} things to read. ${result.tabOrder.length} stops for the Tab key.`;
  $('#now-meta').dataset.fault = '';
  $('#say').textContent = '';
  const own = !sampleId;
  $('#l-findings').disabled = !own || !result.issues.length;
  if (!own) $('#l-findings').checked = false;
  $('#l-findings-note').textContent = own ? `Adds up to eight of the ${result.issues.length} things heard on “${result.title || source}”.` : 'Available after you listen to your own page.';
  renderLetter();
}

const loadSample = (id) => { const s = SAMPLES.find((x) => x.id === id); if (s) load(s.html, { sampleId: s.id, source: `sample: ${s.name}` }); return s; };

// ───────────────────────────── strip and transcript ──────────────

function orderFor(mode) {
  const { items, tabOrder } = state.result;
  if (mode === 'tab') return tabOrder.slice();
  if (mode === 'headings') return items.filter((it) => it.kind === 'heading').map((it) => it.i);
  return items.map((it) => it.i);
}

function setMode(mode) {
  stop();
  state.mode = mode;
  $$('.modes .text-btn').forEach((b) => { const on = b.dataset.mode === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  if (!state.result) return;
  state.order = orderFor(mode);
  state.pos = -1;
  renderStrip();
  renderTape();
}

function renderStrip() {
  const { items } = state.result;
  const strip = $('#strip');
  const marks = state.order.map((i) => el('i', { class: isFault(items[i]) ? 'is-fault' : '' }));
  strip.replaceChildren(...marks);
  const faults = state.order.filter((i) => isFault(items[i])).length;
  strip.setAttribute('aria-label', `${state.order.length} item${state.order.length === 1 ? '' : 's'}, ${faults} with a fault`);
}

function renderTape() {
  const { items } = state.result;
  const rows = state.order.map((i, n) => {
    const it = items[i];
    const fault = it.flags.length > 0;
    return el('li', { class: `line${isFault(it) ? ' is-fault' : ''}`, 'data-pos': n },
      el('button', { type: 'button', class: 'line-btn', onclick: () => jump(n, true) },
        el('span', { class: 'line-no', text: String(n + 1), 'aria-hidden': 'true' }),
        el('span', { class: 'line-say', text: words(it), lang: state.lang }),
        fault ? el('span', { class: 'line-flag', text: faultWords(it) }) : null));
  });
  if (state.mode === 'tab') {
    for (const it of items.filter((x) => x.flags.includes('fake-button') || x.flags.includes('no-keyboard'))) {
      rows.push(el('li', { class: 'line is-ghost' },
        el('span', { class: 'line-btn' },
          el('span', { class: 'line-no', text: '✕', 'aria-hidden': 'true' }),
          el('span', { class: 'line-say', text: it.name || it.say }),
          el('span', { class: 'line-flag', text: 'The Tab key never stops here' }))));
    }
  }
  $('#tape').replaceChildren(...rows);
  const empty = $('#tape-empty');
  empty.hidden = state.order.length > 0;
  if (!state.order.length) empty.textContent = ui().none[state.mode];
}

// ───────────────────────────── playback ──────────────────────────

function setPlaying(on) {
  state.playing = on;
  document.body.classList.toggle('is-playing', on);
  $('#play').classList.toggle('is-playing', on);
  $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('#dark-pause').textContent = on ? 'Pause' : 'Play';
}

function show(n) {
  state.pos = n;
  const it = state.result.items[state.order[n]];
  const fault = isFault(it);

  $$('#strip i').forEach((m, k) => { m.classList.toggle('is-read', k <= n); m.classList.toggle('is-now', k === n); });
  $$('#tape .line.is-now').forEach((r) => r.classList.remove('is-now'));
  const row = $(`#tape .line[data-pos="${n}"]`);
  if (row) {
    row.classList.add('is-now');
    if ($('#words').open && !state.dark) { const tape = $('#tape'); tape.scrollTo({ top: row.offsetTop - tape.offsetTop - tape.clientHeight / 2 + row.clientHeight / 2, behavior: reduce ? 'auto' : 'smooth' }); }
  }
  const line = $('#now-line');
  line.textContent = `“${words(it)}”`;
  line.lang = state.lang;
  line.dataset.fault = fault ? '1' : '';
  $('#now-meta').textContent = it.flags.length ? faultWords(it) : `${n + 1} of ${state.order.length}`;
  $('#now-meta').dataset.fault = fault ? '1' : '';
  pointAt(it.i);

  if (state.dark) {
    const stud = $('#dark-stud');
    stud.classList.toggle('is-fault', fault);
    stud.classList.remove('is-beat'); void stud.offsetWidth; stud.classList.add('is-beat');
    $('#dark-count').textContent = `${n + 1} of ${state.order.length}`;
    const shown = state.showWords || state.silent;
    $('#dark-words').hidden = !shown;
    $('#dark-words').textContent = shown ? `“${words(it)}”` : '';
  }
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
  if (win && (r.top < 40 || r.bottom > frame.clientHeight - 40)) win.scrollTo({ top: win.scrollY + r.top - frame.clientHeight / 2 + r.height / 2 });
}

function sayCurrent() {
  const it = show(state.pos);
  cueFor(it);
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
  $('#now-line').textContent = ui().end[state.mode];
  $('#now-line').dataset.fault = '';
  $('#now-meta').textContent = `${stats.clear} of ${stats.controls} made sense.`;
  $('#now-meta').dataset.fault = '';
  if (state.dark) { endDark(); return; }
  speak(`${ui().end[state.mode]} ${state.mode === 'all' ? ui().summary(stats) : ''}`.trim());
}

function jump(n, andPlay = false) {
  if (!state.result || !state.order.length) return;
  const was = state.playing;
  hush();
  state.pos = Math.max(0, Math.min(state.order.length - 1, n));
  if (andPlay || was) { setPlaying(true); sayCurrent(); return; }
  const it = show(state.pos);
  cueFor(it);
  speak(words(it));
}

// ───────────────────────────── lights off ────────────────────────
// The whole screen goes black: a native modal dialog, so everything behind it
// is inert and Esc closes it. Only sound is left.

const dark = () => $('#dark');

function openDark() {
  if (!state.result || !state.order.length) return;
  stop();
  if (state.mode !== 'all') setMode('all');
  setMissionUi(false);
  mission.note = '';
  state.dark = true;
  state.darkDone = false;
  $('#dark-end').hidden = true;
  $('#dark-stud').hidden = false;
  $('#dark-count').hidden = false;
  $('#dark-pause').hidden = false;
  $('#dark-show').hidden = false;
  $('#dark-on').textContent = 'I give up. Lights on.';
  $('#dark-words').hidden = !(state.showWords || state.silent);
  $('#dark-words').textContent = state.silent ? 'This device has no speech voice, so the words are shown.' : '';
  if (!dark().open) dark().showModal();
  $('#dark-pause').focus();
  state.pos = -1;
  play();
}

// ───────────────────────────── the mission ───────────────────────
// Listening alone has no stakes. The mission gives the listener a job: book
// the ticket with the screen off, moving by Tab as a keyboard user does.

const mission = { on: false, t: null, values: {}, done: {}, start: 0, laps: 0, note: '' };

function missionTargets() {
  if (!state.result) return null;
  const { items } = state.result;
  const field = (re) => items.find((it) => it.kind === 'field' && re.test(it.name || ''));
  const from = field(/^from\b/i);
  const to = field(/^to\b/i);
  const search = items.find((it) => ['button', 'fake'].includes(it.kind) && /search/i.test(it.name || ''));
  return from && to && search ? { from: from.i, to: to.i, search: search.i } : null;
}

function setMissionUi(on) {
  for (const id of ['dark-mission', 'dark-steps', 'dark-keys', 'm-prev', 'm-next', 'm-press']) $(`#${id}`).hidden = !on;
  $('#dark-pause').hidden = on;
}

function markSteps() {
  mission.done.from = (mission.values[mission.t.from] || '').trim().length >= 2;
  mission.done.to = (mission.values[mission.t.to] || '').trim().length >= 2;
  $$('#dark-steps li').forEach((li) => li.classList.toggle('is-done', !!mission.done[li.dataset.step]));
}

function startMission() {
  const t = missionTargets();
  if (!t) { openDark(); return; }
  stop();
  setMode('tab');
  Object.assign(mission, { on: true, t, values: {}, done: {}, start: 0, laps: 0, note: '' });
  state.dark = true;
  state.darkDone = false;
  setMissionUi(true);
  markSteps();
  $('#dark-end').hidden = true;
  $('#dark-stud').hidden = false;
  $('#dark-count').hidden = false;
  $('#dark-count').textContent = '';
  $('#dark-show').hidden = false;
  $('#dark-on').textContent = 'I give up. Lights on.';
  $('#dark-words').hidden = !(state.showWords || state.silent);
  $('#dark-words').textContent = '';
  if (!dark().open) dark().showModal();
  $('#dark-mid').focus();
  state.pos = -1;
  speak('Your mission: book a train ticket. Press Tab to move to the next stop. Type a station in the From box and in the To box. Then press Enter on Search trains.');
}

function missionSay(n) {
  if (!mission.start) mission.start = Date.now();
  const it = show(n);
  cueFor(it);
  const typed = mission.values[it.i];
  speak(typed ? `${words(it)}, ${typed}` : words(it));
}

function missionMove(step) {
  if (!mission.on || !state.order.length) return;
  hush();
  let n = state.pos + step;
  if (n < 0) n = state.order.length - 1;
  if (n >= state.order.length) {
    mission.laps += 1;
    const reachable = state.order.includes(mission.t.search);
    cue('serious');
    speak(reachable ? 'End of the page. Back to the top.' : 'End of the page. You have been to every stop the keyboard can reach. None of them was Search trains.', () => { if (mission.on) missionSay(0); });
    state.pos = -1;
    $('#dark-count').textContent = 'End of the page';
    return;
  }
  missionSay(n);
}

function missionType(key) {
  if (!mission.on || state.pos < 0) return false;
  const it = state.result.items[state.order[state.pos]];
  if (it.kind !== 'field') return false;
  const now = mission.values[it.i] || '';
  mission.values[it.i] = key === 'Backspace' ? now.slice(0, -1) : (now + key).slice(0, 30);
  cue('');
  markSteps();
  if (state.showWords || state.silent) $('#dark-words').textContent = `“${words(it)}” ${mission.values[it.i]}`;
  return true;
}

function missionPress() {
  if (!mission.on) return;
  if (state.pos < 0) { missionMove(1); return; }
  const it = state.result.items[state.order[state.pos]];
  hush();
  if (it.i === mission.t.search) {
    if (mission.done.from && mission.done.to) { missionWin(); return; }
    cue('serious');
    speak('Search trains needs a From station and a To station first.');
    return;
  }
  if (it.kind === 'field') {
    // For touch screens with no keyboard: pressing a box types a station into it.
    if (!mission.values[it.i]) {
      mission.values[it.i] = Object.keys(mission.values).length % 2 ? 'Pune' : 'Delhi';
      markSteps();
      speak(`${mission.values[it.i]} typed.`);
    } else speak(`${words(it)}, ${mission.values[it.i]}`);
    return;
  }
  cue('serious');
  speak(`${words(it)}. Pressed. Nothing happened that you could hear.`);
}

function missionEndUi(text) {
  mission.on = false;
  state.darkDone = true;
  for (const id of ['dark-stud', 'dark-count', 'dark-words', 'dark-show', 'dark-keys', 'm-prev', 'm-next', 'm-press']) $(`#${id}`).hidden = true;
  const end = $('#dark-end');
  end.hidden = false;
  end.textContent = text;
  $('#dark-on').textContent = 'Lights on';
  $('#dark-on').focus();
  speak(text);
}

function missionWin() {
  const secs = Math.max(1, Math.round((Date.now() - mission.start) / 1000));
  mission.done.search = true;
  markSteps();
  $$('#dark-steps li').forEach((li) => li.classList.add('is-done'));
  cue(''); setTimeout(() => cue(''), 140); setTimeout(() => cue(''), 280);
  mission.note = state.fixed
    ? `You booked the ticket in ${secs} seconds, on the page Sunai repaired. Nobody at the site changed a line.`
    : `You booked the ticket in ${secs} seconds. This is what a page built properly feels like.`;
  missionEndUi(`Ticket booked, in ${secs} seconds.`);
}

function missionGiveUp() {
  const reachable = state.order.includes(mission.t.search);
  const n = (mission.done.from ? 1 : 0) + (mission.done.to ? 1 : 0);
  mission.note = reachable
    ? `You stopped after ${n} of 3 steps. The page could be finished; try again.`
    : `You could not book the ticket: ${n} of 3 steps. It was never possible. “Search trains” is a painted box, not a button, so the keyboard can never reach it. That is the web for a blind person, every day.`;
  mission.on = false;
}

function endDark() {
  state.darkDone = true;
  $('#dark-stud').hidden = true;
  $('#dark-count').hidden = true;
  $('#dark-words').hidden = true;
  $('#dark-pause').hidden = true;
  $('#dark-show').hidden = true;
  const end = $('#dark-end');
  end.hidden = false;
  end.textContent = state.fixed ? 'That was the same page, after Sunai repaired it.'
    : state.sampleId === 'rail-broken' ? 'That was the whole form. Could you have booked the ticket?'
    : state.sampleId === 'rail-fixed' ? 'Same form. Only the markup changed.'
      : 'That was the whole page. Could you have used it?';
  $('#dark-on').textContent = 'Lights on';
  $('#dark-on').focus();
  speak(end.textContent);
}

function closeDark() {
  if (!state.dark) return;
  state.dark = false;
  if (mission.on) missionGiveUp();
  stop();
  if (dark().open) dark().close();
  if (!$('#dark-mission').hidden) { setMissionUi(false); setMode('all'); state.darkDone = true; }
  $('#v-mission').hidden = !mission.note;
  $('#v-mission').textContent = mission.note;
  setCover(false);
  $('#words').open = true;
  // Everything was heard or abandoned: show the whole strip as read.
  if (state.darkDone) $$('#strip i').forEach((m) => { m.classList.add('is-read'); m.classList.remove('is-now'); });
  const head = $('#v-head');
  head.scrollIntoView({ behavior: 'auto', block: 'start' });
  head.focus({ preventScroll: true });
}

// ───────────────────────────── the page preview ──────────────────

function setCover(covered) {
  $('#stage').classList.toggle('is-dark', covered);
  const frame = $('#preview');
  frame.toggleAttribute('inert', covered);
  frame.setAttribute('aria-hidden', String(covered));
}

// ───────────────────────────── verdict ───────────────────────────

function renderVerdict() {
  const { stats } = state.result;
  const lost = stats.controls - stats.clear;
  const fixed = state.fixed;
  $('#verdict').dataset.tone = lost && !fixed ? 'bad' : 'good';
  const headings = stats.headings === 0 ? 'There are no headings to skim by.' : `There ${stats.headings === 1 ? 'is 1 heading' : `are ${stats.headings} headings`} to skim by.`;
  if (fixed) {
    const t = tally(fixed);
    $('#v-head').textContent = `${state.before.clear} → ${stats.clear} of ${stats.controls} make sense.`;
    $('#v-text').textContent = fixed.length
      ? `Sunai repaired this page without its developer: ${t.names} given a name, ${t.reach} made reachable by keyboard, ${t.headings} heading${t.headings === 1 ? '' : 's'} found. ${lost ? `${lost} it could not guess.` : 'Nothing is left unnamed.'}`
      : 'Sunai found nothing here it could repair by itself. What is left needs the people who run the site.';
  } else {
    $('#v-head').textContent = `${stats.clear} of ${stats.controls} made sense.`;
    $('#v-text').textContent = lost === 0
      ? `Every link, button, field and picture said what it was. ${headings}`
      : `The other ${lost} link${lost === 1 ? '' : 's'}, buttons, fields or pictures could not be identified by ear. ${stats.unreachable ? `${stats.unreachable} cannot be reached with the Tab key. ` : ''}${headings}`;
  }
  $('#v-fix').hidden = !!fixed || (lost === 0 && stats.headings > 0 && stats.unreachable === 0);
  $('#v-hear').hidden = !fixed || !fixed.length;
  $('#v-save').hidden = !fixed || !fixed.length || !!state.sampleId;
  $('#fix-box').hidden = !fixed || !fixed.length;
  $('#fix-note').hidden = !fixed || !fixed.length;
  if (fixed) {
    $('#fix-sum').textContent = `What Sunai changed (${fixed.length})`;
    const verb = { name: 'Named', reach: 'Made reachable', order: 'Put back in Tab order', heading: 'Made a heading', title: 'Page title set' };
    $('#fix-list').replaceChildren(...fixed.map((c) => el('li', {},
      el('b', { text: `${verb[c.type]}${c.name ? ': ' : ''}` }), c.name ? el('q', { text: c.name }) : null,
      el('span', { class: 'small', text: c.type === 'name' || c.type === 'title' ? ` from ${c.from}` : ` (${c.from})` }))));
  }
  const next = $('#v-next');
  const pair = fixed && state.sampleId === 'rail-broken' ? ['rail-fixed', 'Try the form a developer fixed properly']
    : state.sampleId === 'rail-fixed' ? ['rail-broken', 'Try the broken form again'] : null;
  next.hidden = !pair;
  if (pair) { next.textContent = pair[1]; next.dataset.go = pair[0]; }
}

/** Repair the loaded page, then show the studs turning into bars. */
function fixPage() {
  if (!state.result || state.fixed) return;
  const was = orderFor('all').map((i) => isFault(state.result.items[i]));
  load(state.html, { sampleId: state.sampleId, source: state.source, css: state.css, fix: true });
  const { stats } = state.result;
  const done = `Repaired. ${stats.clear} of ${stats.controls} now make sense. ${state.fixed.length} changes.`;
  const marks = $$('#strip i');
  const head = $('#v-head');
  if (reduce || marks.length !== was.length) { $('#say').textContent = done; head.focus({ preventScroll: true }); return; }
  const now = marks.map((m) => m.classList.contains('is-fault'));
  marks.forEach((m, k) => m.classList.toggle('is-fault', was[k]));
  $('#strip').scrollIntoView({ behavior: 'smooth', block: 'center' });
  let delay = 500;
  marks.forEach((m, k) => {
    if (was[k] === now[k]) return;
    setTimeout(() => { m.classList.toggle('is-fault', now[k]); m.classList.add('is-flip'); cue(''); }, delay);
    delay += 110;
  });
  setTimeout(() => {
    $('#say').textContent = done;
    head.classList.remove('is-pop'); void head.offsetWidth; head.classList.add('is-pop');
    head.scrollIntoView({ behavior: 'smooth', block: 'center' });
    head.focus({ preventScroll: true });
  }, delay + 500);
}

// ───────────────────────────── problems ──────────────────────────

function renderIssues() {
  const groups = groupIssues(state.result.issues);
  const { items } = state.result;
  $('#problems-empty').hidden = true;
  $('#copy-md').disabled = false;
  $('#save-md').disabled = false;
  if (!groups.length) {
    $('#issues').replaceChildren(el('p', { class: 'all-clear', text: 'Nothing to fix. Sunai heard every control say what it is.' }));
    return;
  }
  $('#issues').replaceChildren(...groups.map((g) => {
    const hits = g.hits.filter((h) => h.item !== null).slice(0, 5).map((h) => {
      const it = items[h.item];
      return el('li', { class: 'hit' },
        el('span', {}, 'Heard: ', el('q', { text: words(it), lang: state.lang })),
        it.sel ? el('span', { class: 'small' }, 'Where: ', el('code', { text: it.sel })) : null,
        it.html ? el('code', { text: it.html }) : null,
        el('button', { type: 'button', class: 'text-btn', onclick: () => goToItem(h.item), text: 'Hear it in place' }));
    });
    const more = g.hits.length - hits.length;
    const studs = { blocker: '●●●', serious: '●●', minor: '●' }[g.sev];
    return el('article', { class: 'row' },
      el('h3', {},
        el('span', { class: 'studs', text: studs, 'aria-hidden': 'true' }),
        el('span', { text: g.title }),
        el('span', { class: 'sev', text: `${SEV_WORD[g.sev]} · ${g.hits.length} time${g.hits.length === 1 ? '' : 's'} · WCAG ${g.wcag}` })),
      el('p', { text: g.why }),
      hits.length ? el('ul', { class: 'hits' }, hits, more > 0 ? el('li', { class: 'small', text: `and ${more} more` }) : null) : null,
      el('div', {}, el('span', { class: 'fix-label', text: 'The fix' }), el('pre', {}, el('code', { text: g.fix }))));
  }));
}

function goToItem(i) {
  if (state.mode !== 'all') setMode('all');
  setCover(false);
  $('#words').open = true;
  $('#now-line').scrollIntoView({ behavior: 'auto', block: 'center' });
  jump(state.order.indexOf(i), false);
}

// ───────────────────────────── what Sunai itself says ────────────

const SAY = {
  en: {
    summary: (st) => `${st.clear} of ${st.controls} links, buttons, fields and pictures made sense. ${st.unreachable} cannot be reached with the Tab key. ${st.headings} headings.`,
    end: { all: 'That was the whole page.', tab: 'That is everything the Tab key can reach.', headings: 'Those are all the headings.' },
    none: { all: 'Nothing to read.', tab: 'Nothing on this page can be reached with the Tab key.', headings: 'No headings at all. A screen reader user cannot skim this page; they have to listen to all of it.' },
    help: 'Press play to hear the page, or Lights off to hear it with the screen black. Say or choose: stop, next, go back, headings, summary. Single-key shortcuts can be turned on under More controls.',
    listening: 'Listening', notHeard: 'I did not catch a command. Say help to hear what you can say.', noMic: 'Voice commands are not available in this browser. Every command also has a button.',
    cannot: 'I only read pages aloud. This is a safe copy for listening, so I cannot fill it in or submit it.',
    lang: 'Reader language: English.', speed: (label) => `Speed: ${label}.`, screen: { on: 'Page shown.', off: 'Page covered.' },
    mode: { all: 'Reading everything.', tab: 'Only what the Tab key reaches.', headings: 'Headings only.' },
  },
  hi: {
    summary: (st) => `${st.controls} में से ${st.clear} लिंक, बटन, फ़ील्ड और चित्र समझ में आए। ${st.unreachable} तक टैब कुंजी नहीं पहुँचती। ${st.headings} शीर्षक।`,
    end: { all: 'पूरा पेज यही था।', tab: 'टैब कुंजी बस यहीं तक पहुँचती है।', headings: 'सारे शीर्षक यही हैं।' },
    none: { all: 'पढ़ने के लिए कुछ नहीं है।', tab: 'इस पेज पर टैब कुंजी से कुछ भी नहीं पहुँचता।', headings: 'इस पेज पर कोई शीर्षक नहीं है। सब कुछ सुनना पड़ेगा।' },
    help: 'पेज सुनने के लिए प्ले दबाएँ, या स्क्रीन काली करके सुनने के लिए लाइट्स ऑफ़ दबाएँ। बोलें या चुनें: रुको, अगला, पीछे, शीर्षक, नतीजा। एक कुंजी वाले शॉर्टकट मोर कंट्रोल्स में चालू किए जा सकते हैं।',
    listening: 'सुन रहा हूँ', notHeard: 'कोई आदेश समझ नहीं आया। क्या बोल सकते हैं, यह जानने के लिए मदद बोलें।', noMic: 'इस ब्राउज़र में बोलकर आदेश देना उपलब्ध नहीं है। हर आदेश का एक बटन भी है।',
    cannot: 'मैं केवल पेज पढ़कर सुनाता हूँ। यह सुनने के लिए एक सुरक्षित प्रति है, इसलिए मैं इसे भर या भेज नहीं सकता।',
    lang: 'पढ़ने की भाषा: हिन्दी।', speed: (label) => `गति: ${label}।`, screen: { on: 'पेज दिख रहा है।', off: 'पेज ढका है।' },
    mode: { all: 'सब कुछ पढ़ रहा हूँ।', tab: 'केवल टैब कुंजी वाली चीज़ें।', headings: 'केवल शीर्षक।' },
  },
  es: {
    summary: (st) => `${st.clear} de ${st.controls} enlaces, botones, campos e imágenes se entendieron. ${st.unreachable} no se alcanzan con la tecla Tab. ${st.headings} encabezados.`,
    end: { all: 'Esa era toda la página.', tab: 'Eso es todo lo que alcanza la tecla Tab.', headings: 'Esos son todos los encabezados.' },
    none: { all: 'No hay nada que leer.', tab: 'Nada en esta página se alcanza con la tecla Tab.', headings: 'Esta página no tiene encabezados. Hay que escucharla entera.' },
    help: 'Pulsa reproducir para oír la página, o Lights off para oírla con la pantalla en negro. Di o elige: para, siguiente, atrás, encabezados, resumen. Los atajos de una tecla se activan en More controls.',
    listening: 'Escuchando', notHeard: 'No entendí ninguna orden. Di ayuda para oír lo que puedes decir.', noMic: 'Las órdenes de voz no están disponibles en este navegador. Cada orden tiene también un botón.',
    cannot: 'Solo leo páginas en voz alta. Esta es una copia segura para escuchar, así que no puedo rellenarla ni enviarla.',
    lang: 'Idioma del lector: español.', speed: (label) => `Velocidad: ${label}.`, screen: { on: 'Página visible.', off: 'Página cubierta.' },
    mode: { all: 'Leyendo todo.', tab: 'Solo lo que alcanza la tecla Tab.', headings: 'Solo encabezados.' },
  },
};
const ui = () => SAY[state.lang] || SAY.en;

/** Say something as Sunai itself. Written to one status region, and spoken. */
function tell(text, then = () => {}) {
  hush();
  setPlaying(false);
  $('#say').textContent = text;
  speak(text, then);
}

function setLang(code) {
  state.lang = LANGS[code] ? code : 'en';
  $('#lang').value = state.lang;
  settleVoice();
  if (!state.result) return;
  const pos = state.pos;
  renderTape();
  if (pos >= 0) show(pos);
  renderIssues();
}

function nudgeSpeed(dir) {
  const sel = $('#rate');
  sel.selectedIndex = Math.max(0, Math.min(sel.options.length - 1, sel.selectedIndex + dir));
  state.rate = Number(sel.value);
  return sel.options[sel.selectedIndex].textContent;
}

/** Carry out one command, from a key or from speech. */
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
  else if (cmd === 'screen') { setCover(arg === 'off'); tell(ui().screen[arg]); }
  else if (cmd === 'speed') { const label = nudgeSpeed(arg); const was = state.playing; tell(ui().speed(label), () => { if (was) play(); }); }
  else if (cmd === 'summary') { if (state.result) tell(ui().summary(state.result.stats)); }
  else if (cmd === 'open') { if (loadSample(arg)) play(); }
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
    $('#say').textContent = `Heard: “${heard[0]}”`;
    run(command);
  };
  rec.onerror = (e) => {
    handled = true;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') tell('The microphone is blocked for this site. Allow it in the address bar, or use the buttons.');
    else if (e.error !== 'aborted') tell(ui().notHeard, () => { if (wasPlaying) play(); });
  };
  rec.onend = () => {
    listening = null;
    mic.setAttribute('aria-pressed', 'false');
    $('#mic-label').textContent = 'Say a command';
    if (!handled && wasPlaying) play();
  };
  listening = rec;
  try { rec.start(); } catch { listening = null; tell(ui().noMic); }
}

// ───────────────────────────── the letter ────────────────────────

function letterInput() {
  const findings = $('#l-findings').checked && state.result && !state.sampleId
    ? groupIssues(state.result.issues).flatMap((g) => g.hits.filter((h) => h.item !== null).map((h) => ({ title: g.title, say: state.result.items[h.item].say, sel: state.result.items[h.item].sel })))
    : [];
  return {
    lang: $('input[name="l-lang"]:checked').value,
    url: $('#l-url').value,
    task: $('#l-task').value,
    reader: $('#l-reader').value,
    name: $('#l-name').value,
    symptoms: $$('#l-symptoms input:checked').map((c) => c.value),
    india: $('#l-india').checked,
    findings,
  };
}

function renderLetter() {
  const input = letterInput();
  const letter = buildLetter(input);
  const out = $('#l-out');
  out.value = `${letter.subject}\n\n${letter.body}`;
  out.lang = input.lang;
  $('#l-mail').href = mailtoFor(letter);
  // Symptom labels follow the letter's language.
  $$('#l-symptoms label').forEach((label) => {
    const s = SYMPTOMS.find((x) => x.id === label.dataset.id);
    label.lastChild.textContent = ` ${s[input.lang].pick}`;
    label.lang = input.lang;
  });
  return letter;
}

function initLetter() {
  $('#l-symptoms').replaceChildren(...SYMPTOMS.map((s) =>
    el('label', { class: 'check', 'data-id': s.id }, el('input', { type: 'checkbox', value: s.id }), ` ${s.en.pick}`)));
  $('#letter-form').addEventListener('input', renderLetter);
  $('#letter-form').addEventListener('change', renderLetter);
  $('#letter-form').addEventListener('submit', (e) => e.preventDefault());
  const status = (text) => { $('#l-status').textContent = text; };
  $('#l-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#l-out').value); status('Letter copied. Paste it into an email or the site’s contact form.'); } catch { $('#l-out').select(); status('Copying is blocked here. The letter is selected: press Ctrl+C.'); }
  });
  if (navigator.share) {
    $('#l-share').hidden = false;
    $('#l-share').addEventListener('click', async () => {
      const letter = renderLetter();
      try { await navigator.share({ title: letter.subject, text: letter.body }); } catch { /* the person closed the share sheet */ }
    });
  }
  $('#l-save').addEventListener('click', () => saveText($('#l-out').value, 'letter.txt', 'text/plain'));
  renderLetter();
}

function saveText(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ───────────────────────────── wiring ────────────────────────────

function init() {
  initVoices();

  // Theme: black on yellow, or yellow on black.
  const setTheme = (darkTheme) => {
    document.documentElement.dataset.theme = darkTheme ? 'dark' : 'light';
    $('#theme').setAttribute('aria-pressed', String(darkTheme));
    $('meta[name="theme-color"]').content = darkTheme ? '#0c0c0b' : '#ffd21f';
    store.set('sunai-theme', darkTheme ? 'dark' : 'light');
  };
  setTheme(store.get('sunai-theme') === 'dark');
  $('#theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme !== 'dark'));

  $('#samples').replaceChildren(...SAMPLES.map((s) =>
    el('button', { type: 'button', class: 'text-btn', 'data-id': s.id, 'aria-pressed': 'false', onclick: () => loadSample(s.id), text: s.name })));

  // Lights off.
  $('#hero-dark').addEventListener('click', () => { loadSample(SAMPLES[0].id); startMission(); });
  $('#m-prev').addEventListener('click', () => missionMove(-1));
  $('#m-next').addEventListener('click', () => missionMove(1));
  $('#m-press').addEventListener('click', missionPress);
  dark().addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeDark(); return; }
    if (!mission.on || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') { e.preventDefault(); missionMove(e.shiftKey ? -1 : 1); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); missionMove(1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); missionMove(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); missionPress(); }
    else if (e.key.length === 1 || e.key === 'Backspace') { if (missionType(e.key)) e.preventDefault(); else if (e.key === ' ') { e.preventDefault(); missionPress(); } }
  });
  $('#dark-btn').addEventListener('click', openDark);
  $('#dark-on').addEventListener('click', closeDark);
  $('#dark-pause').addEventListener('click', () => (state.playing ? stop() : play()));
  $('#dark-show').addEventListener('click', (e) => {
    state.showWords = !state.showWords;
    e.currentTarget.setAttribute('aria-pressed', String(state.showWords));
    if (state.pos >= 0 && !state.darkDone) show(state.pos);
  });
  dark().addEventListener('cancel', (e) => { e.preventDefault(); closeDark(); }); // Esc
  dark().addEventListener('close', closeDark);
  $('#v-next').addEventListener('click', (e) => { loadSample(e.currentTarget.dataset.go); startMission(); });
  $('#v-fix').addEventListener('click', fixPage);
  $('#v-hear').addEventListener('click', startMission);
  $('#v-save').addEventListener('click', () => saveText(state.fixedHtml, 'repaired-page.html', 'text/html'));

  // The same thing as text, for anyone who will not or cannot listen.
  $('#as-text').addEventListener('click', (e) => {
    e.preventDefault();
    if (!state.result) loadSample(SAMPLES[0].id);
    setCover(false);
    const box = $('#words');
    box.open = true;
    box.scrollIntoView({ behavior: 'auto', block: 'start' });
    $('#words-sum').focus({ preventScroll: true });
  });

  $('#play').addEventListener('click', () => (state.playing ? stop() : play()));
  $('#prev').addEventListener('click', () => jump(state.pos - 1));
  $('#next').addEventListener('click', () => jump(state.pos + 1));
  $('#rate').addEventListener('change', (e) => { state.rate = Number(e.target.value); if (state.playing) jump(state.pos, true); });
  $('#lang').addEventListener('change', (e) => { const was = state.playing; setLang(e.target.value); if (was) jump(state.pos, true); });
  $$('.modes .text-btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#cover-open').addEventListener('click', () => setCover(false));
  $('#mic').addEventListener('click', listenForCommand);
  $('#help-btn').addEventListener('click', () => tell(ui().help));

  // Your own page.
  const runOwn = (html, source) => {
    if (!html.trim()) { $('#own-status').textContent = 'Paste some HTML first.'; return; }
    if (html.length > 3_000_000) { $('#own-status').textContent = 'That page is over 3 MB. Paste a smaller part of it.'; return; }
    load(html, { source });
    $('#own-status').textContent = `Loaded. ${state.result.items.length} things to read. Use play or Lights off above.`;
    $('#listen').scrollIntoView({ behavior: 'auto', block: 'start' });
    $('#play').focus({ preventScroll: true });
  };
  $('#own-run').addEventListener('click', () => runOwn($('#own-html').value, 'pasted HTML'));
  $('#own-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    $('#own-html').value = text.slice(0, 200_000);
    runOwn(text, `file: ${file.name}`);
  });

  // Bookmark: on any site it opens Sunai and hands over that page's current
  // HTML (and the style rules it may read), tab to tab.
  const home = location.origin + location.pathname;
  const marklet = `(()=>{const u=${JSON.stringify(home)},w=open(u+'?from=page#listen');if(!w){alert('Allow pop-ups for this site, then click again.');return}let c='';for(const s of document.styleSheets){try{for(const r of s.cssRules){c+=r.cssText+'\\n';if(c.length>4e5)break}}catch(e){}}const h='<!doctype html>'+document.documentElement.outerHTML,f=e=>{if(e.source===w&&e.data==='sunai-ready'){w.postMessage({sunai:h,css:c,url:location.href},new URL(u).origin);removeEventListener('message',f)}};addEventListener('message',f)})()`;
  const link = $('#bookmarklet');
  link.setAttribute('href', `javascript:${encodeURIComponent(marklet)}`);
  const keepMsg = (e) => { e.preventDefault(); $('#marklet-status').textContent = 'This is a bookmark to keep, so pressing it here does nothing. Drag it to your bookmarks bar (Ctrl+Shift+B shows the bar), or right-click it and choose “Bookmark link”. Then press it on the page you want.'; };
  link.addEventListener('click', keepMsg);
  $('#fix-marklet').setAttribute('href', repairBookmark());
  $('#fix-marklet').addEventListener('click', keepMsg);

  let arrived = false;
  if (new URLSearchParams(location.search).get('from') === 'page' && window.opener) {
    addEventListener('message', (e) => {
      if (arrived || e.source !== window.opener || typeof e.data?.sunai !== 'string') return;
      arrived = true;
      let from = 'another tab';
      try { from = new URL(String(e.data.url)).href.slice(0, 200); } catch { /* keep the default */ }
      load(e.data.sunai.slice(0, 3_000_000), { source: from, css: typeof e.data.css === 'string' ? e.data.css.slice(0, 400_000) : '' });
      $('#l-url').value = from; renderLetter();
      $('#now-line').textContent = 'Got the page. Press play, or turn the lights off.';
      history.replaceState(null, '', `${location.pathname}#listen`);
    });
    let tries = 0;
    const knock = () => {
      if (arrived) return;
      if (tries++ > 25) { $('#now-line').textContent = 'The page did not arrive. That site blocks handing its content to another tab. Use the paste box under “Try your own page”.'; return; }
      try { window.opener.postMessage('sunai-ready', '*'); } catch { /* opener gone */ }
      setTimeout(knock, 200);
    };
    knock();
  }

  // Report.
  const report = () => toMarkdown(state.result, state.source);
  $('#copy-md').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try { await navigator.clipboard.writeText(report()); btn.textContent = 'Copied'; } catch { btn.textContent = 'Copy failed'; }
    setTimeout(() => { btn.textContent = 'Copy the report'; }, 1600);
  });
  $('#save-md').addEventListener('click', () => saveText(report(), 'sunai-report.md', 'text/markdown'));

  // Single-key shortcuts are opt-in: the same keys belong to screen readers.
  const keys = $('#keys');
  state.keys = store.get('sunai-keys') === '1';
  keys.checked = state.keys;
  keys.addEventListener('change', () => { state.keys = keys.checked; store.set('sunai-keys', state.keys ? '1' : '0'); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !state.dark) { stop(); return; }
    if (!state.keys || state.dark || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input, textarea, select')) return;
    const onControl = e.target.closest('button, a, summary');
    if (e.key === ' ' || e.key === 'Enter') { if (onControl) return; e.preventDefault(); state.playing ? stop() : play(); return; }
    const k = e.key.toLowerCase();
    if (k === 'v') { e.preventDefault(); listenForCommand(); return; }
    if (k === 'l') { e.preventDefault(); const codes = Object.keys(LANGS); setLang(codes[(codes.indexOf(state.lang) + 1) % codes.length]); tell(ui().lang); return; }
    const map = {
      arrowright: { cmd: 'next' }, arrowdown: { cmd: 'next' }, arrowleft: { cmd: 'prev' }, arrowup: { cmd: 'prev' },
      k: { cmd: state.playing ? 'stop' : 'play' }, r: { cmd: 'repeat' },
      e: { cmd: 'mode', arg: 'all' }, t: { cmd: 'mode', arg: 'tab' }, h: { cmd: 'mode', arg: 'headings' },
      s: { cmd: 'screen', arg: $('#stage').classList.contains('is-dark') ? 'on' : 'off' },
      '+': { cmd: 'speed', arg: 1 }, '=': { cmd: 'speed', arg: 1 }, '-': { cmd: 'speed', arg: -1 },
      1: { cmd: 'open', arg: SAMPLES[0].id }, 2: { cmd: 'open', arg: SAMPLES[1].id }, 3: { cmd: 'open', arg: SAMPLES[2].id },
      '?': { cmd: 'help' }, '/': { cmd: 'help' },
    };
    const command = map[k];
    if (!command || (k.startsWith('arrow') && onControl)) return;
    e.preventDefault();
    run(command);
  });

  addEventListener('pagehide', hush);

  initLetter();
  loadSample(SAMPLES[0].id); // something to listen to before the first click
}

init();
