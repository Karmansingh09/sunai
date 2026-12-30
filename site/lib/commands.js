// Turn a spoken (or typed) sentence into one Sunai command.
// Pure text matching, so it can be tested without a microphone.
// Understands English, Hindi and common Hinglish spellings.

const has = (text, words) => words.some((w) => (/^[a-z ]+$/.test(w) ? new RegExp(`(^| )${w}( |$)`).test(text) : text.includes(w)));

const SAMPLE_WORDS = [
  ['rail-fixed', ['repaired', 'fixed', 'good one', 'second', 'ठीक', 'दूसरा', 'sahi']],
  ['sale', ['sale', 'shop', 'store', 'third', 'दुकान', 'सेल', 'तीसरा', 'dukaan']],
  ['rail-broken', ['train', 'booking', 'ticket', 'form', 'broken', 'first', 'ट्रेन', 'टिकट', 'फ़ॉर्म', 'फॉर्म', 'पहला']],
];

/** Returns { cmd, arg? } or null when nothing matched. */
export function parseCommand(input) {
  const text = String(input || '').toLowerCase().replace(/[.,!?¿¡।"'’]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;

  if (has(text, ['stop', 'pause', 'quiet', 'wait', 'silence', 'shut up', 'ruko', 'ruk', 'bas', 'रुको', 'रुक', 'बस', 'चुप', 'बंद करो', 'para', 'pausa', 'alto'])) return { cmd: 'stop' };
  if (has(text, ['help', 'what can i say', 'commands', 'madad', 'मदद', 'सहायता', 'ayuda'])) return { cmd: 'help' };

  if (has(text, ['hindi', 'हिन्दी', 'हिंदी'])) return { cmd: 'lang', arg: 'hi' };
  if (has(text, ['english', 'angrezi', 'अंग्रेज़ी', 'अंग्रेजी', 'inglés', 'ingles'])) return { cmd: 'lang', arg: 'en' };
  if (has(text, ['spanish', 'español', 'espanol'])) return { cmd: 'lang', arg: 'es' };

  if (has(text, ['open', 'load', 'show me', 'switch to', 'kholo', 'खोलो', 'दिखाओ', 'abre', 'abrir'])) {
    for (const [id, words] of SAMPLE_WORDS) if (has(text, words)) return { cmd: 'open', arg: id };
  }

  if (has(text, ['screen on', 'turn on the screen', 'show the page', 'show screen', 'स्क्रीन चालू', 'screen chalu'])) return { cmd: 'screen', arg: 'on' };
  if (has(text, ['screen off', 'turn off the screen', 'hide the page', 'hide screen', 'स्क्रीन बंद', 'screen band'])) return { cmd: 'screen', arg: 'off' };

  if (has(text, ['summary', 'verdict', 'result', 'score', 'how many problems', 'what is wrong', 'whats wrong', 'problems', 'नतीजा', 'परिणाम', 'कितनी गलतियाँ', 'natija', 'resumen', 'resultado'])) return { cmd: 'summary' };

  if (has(text, ['headings', 'heading', 'outline', 'शीर्षक', 'हेडिंग', 'encabezados'])) return { cmd: 'mode', arg: 'headings' };
  if (has(text, ['tab', 'keyboard', 'tab key', 'टैब', 'कीबोर्ड', 'teclado'])) return { cmd: 'mode', arg: 'tab' };
  if (has(text, ['everything', 'whole page', 'all of it', 'read all', 'सब कुछ', 'पूरा पेज', 'sab kuch', 'todo'])) return { cmd: 'mode', arg: 'all' };

  if (has(text, ['faster', 'speed up', 'quicker', 'tez', 'तेज़', 'तेज', 'más rápido', 'mas rapido'])) return { cmd: 'speed', arg: 1 };
  if (has(text, ['slower', 'slow down', 'dheere', 'धीरे', 'धीमा', 'más lento', 'mas lento'])) return { cmd: 'speed', arg: -1 };

  if (has(text, ['start over', 'from the top', 'beginning', 'restart', 'shuru se', 'शुरू से', 'desde el principio'])) return { cmd: 'restart' };
  if (has(text, ['repeat', 'again', 'say that again', 'what was that', 'where am i', 'dobara', 'phir se', 'दोबारा', 'फिर से', 'repite', 'otra vez'])) return { cmd: 'repeat' };
  if (has(text, ['next', 'forward', 'skip', 'aage', 'agla', 'अगला', 'आगे', 'siguiente'])) return { cmd: 'next' };
  if (has(text, ['back', 'previous', 'before', 'peeche', 'pichla', 'पिछला', 'पीछे', 'anterior', 'atrás', 'atras'])) return { cmd: 'prev' };

  if (has(text, ['play', 'read', 'start', 'go', 'continue', 'resume', 'listen', 'padho', 'suno', 'chalao', 'shuru', 'पढ़ो', 'पढ़ो', 'सुनाओ', 'चलाओ', 'शुरू', 'lee', 'leer', 'reproducir', 'empieza'])) return { cmd: 'play' };

  if (has(text, ['book', 'buy', 'pay', 'submit', 'click', 'press', 'fill', 'type', 'बुक', 'खरीदो', 'comprar', 'reservar'])) return { cmd: 'cannot' };
  return null;
}
