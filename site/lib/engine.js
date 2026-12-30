// Sunai engine: turn a parsed HTML document into the sequence of things a
// screen reader would say, and record every place where what is said is not
// enough to use the page.
//
// It reads markup only. It does not run the page's scripts or apply its style
// sheets, so it works on any Document: the browser's DOMParser or a test DOM.

/** Every problem Sunai can report. `sev`: blocker > serious > minor. */
export const RULES = {
  'button-no-name': {
    sev: 'blocker', wcag: '4.1.2',
    title: 'Button with no name',
    why: 'The reader says only "button". Nobody can tell what it does without pressing it.',
    fix: '<button aria-label="Swap stations">…icon…</button>',
  },
  'link-no-name': {
    sev: 'blocker', wcag: '2.4.4',
    title: 'Link with no name',
    why: 'With no text to read, the reader falls back to spelling out the web address.',
    fix: '<a href="/cart"><img src="cart.svg" alt="Cart"></a>',
  },
  'field-no-label': {
    sev: 'blocker', wcag: '3.3.2',
    title: 'Form field with no label',
    why: 'The reader says only "edit text". The person has to guess what to type.',
    fix: '<label for="from">From station</label>\n<input id="from">',
  },
  'fake-button': {
    sev: 'blocker', wcag: '2.1.1',
    title: 'Clickable element a keyboard cannot reach',
    why: 'The Tab key never stops on it, so it cannot be pressed from a keyboard. Some screen readers call it "clickable"; others read it as plain text.',
    fix: '<button type="button">Search trains</button>',
  },
  'img-no-alt': {
    sev: 'serious', wcag: '1.1.1',
    title: 'Image with no description',
    why: 'Many readers fall back to the file name; others skip the picture. Either way the listener gets nothing.',
    fix: '<img src="…" alt="Platform map of the station">\n<!-- or alt="" if it is decoration -->',
  },
  'img-bad-alt': {
    sev: 'minor', wcag: '1.1.1',
    title: 'Image description says nothing',
    why: 'A file name or the word "image" tells the listener nothing about what is shown.',
    fix: '<img src="…" alt="What the picture shows, in a few words">',
  },
  'field-placeholder-only': {
    sev: 'serious', wcag: '3.3.2',
    title: 'Field named only by its placeholder',
    why: 'The hint vanishes on typing and some readers never announce it.',
    fix: '<label for="email">Email</label>\n<input id="email" placeholder="you@example.com">',
  },
  'link-vague': {
    sev: 'serious', wcag: '2.4.4',
    title: 'Link text that means nothing alone',
    why: 'People list all links on a page to jump around. A list of "click here" is useless.',
    fix: '<a href="/refunds">Read the refund rules</a>',
  },
  'no-keyboard': {
    sev: 'serious', wcag: '2.1.1',
    title: 'Announced as a button, but the Tab key skips it',
    why: 'It has a button role but no tabindex, so a keyboard user hears it and cannot reach it.',
    fix: '<button type="button">…</button>\n<!-- a real button is focusable for free -->',
  },
  'frame-no-title': {
    sev: 'serious', wcag: '4.1.2',
    title: 'Embedded frame with no title',
    why: 'The reader says "frame" and the person cannot tell if it is a map, a video or an advert.',
    fix: '<iframe title="Seat map" src="…"></iframe>',
  },
  'autoplay': {
    sev: 'serious', wcag: '1.4.2',
    title: 'Media that plays by itself',
    why: 'It talks over the screen reader, so the person can hear neither.',
    fix: '<video controls>…</video>\n<!-- no autoplay -->',
  },
  'video-no-captions': {
    sev: 'minor', wcag: '1.2.2',
    title: 'Video with no captions track',
    why: 'Deaf and hard-of-hearing visitors get nothing from the audio.',
    fix: '<video controls>\n  <track kind="captions" src="captions.vtt" srclang="en">\n</video>',
  },
  'empty-heading': {
    sev: 'minor', wcag: '1.3.1',
    title: 'Empty heading',
    why: 'The reader announces a heading and then says nothing.',
    fix: 'Remove the empty heading, or give it text.',
  },
  'tabindex-positive': {
    sev: 'minor', wcag: '2.4.3',
    title: 'Forced tab order',
    why: 'A positive tabindex pulls this element to the front, so focus jumps around the page.',
    fix: 'Remove tabindex="…" and put the element where it belongs in the HTML.',
  },
  'table-no-headers': {
    sev: 'minor', wcag: '1.3.1',
    title: 'Table with no header cells',
    why: 'Each cell is read as a bare value with no column name to say what it means.',
    fix: '<tr><th scope="col">Train</th><th scope="col">Departs</th></tr>',
  },
  'page-no-title': {
    sev: 'serious', wcag: '2.4.2',
    title: 'Page has no title',
    why: 'The title is the first thing read and the name of the tab. Without it the reader reads the address.',
    fix: '<title>Book a ticket – RailYatra</title>',
  },
  'page-no-lang': {
    sev: 'serious', wcag: '3.1.1',
    title: 'Page does not say what language it is in',
    why: 'The reader guesses, and may read Hindi with an English voice or the reverse.',
    fix: '<html lang="en">',
  },
  'page-no-headings': {
    sev: 'serious', wcag: '1.3.1',
    title: 'Page has no headings',
    why: 'Headings are how screen reader users skim. With none, they must listen to everything.',
    fix: '<h1>Book a ticket</h1>\n<h2>Passenger details</h2>',
  },
  'page-no-h1': {
    sev: 'minor', wcag: '1.3.1',
    title: 'No main heading',
    why: 'There is no level 1 heading to say what the page is about.',
    fix: '<h1>What this page is for</h1>',
  },
  'heading-skip': {
    sev: 'minor', wcag: '1.3.1',
    title: 'Heading levels skip',
    why: 'Jumping from one level to a much deeper one suggests a section is missing.',
    fix: 'Follow an <h2> with an <h3>, not an <h5>.',
  },
  'page-no-main': {
    sev: 'minor', wcag: '2.4.1',
    title: 'No main region',
    why: 'There is no landmark to jump to, so the menu is heard again on every page.',
    fix: '<main>…the page content…</main>',
  },
};

export const SEVERITY = ['blocker', 'serious', 'minor'];

const VAGUE = new Set([
  'click here', 'here', 'click', 'read more', 'more', 'learn more', 'know more', 'more info',
  'details', 'view', 'view more', 'link', 'this', 'go', 'continue', 'see more', 'more details',
]);
const POINTLESS_ALT = new Set(['image', 'img', 'photo', 'picture', 'pic', 'banner', 'icon', 'logo', 'graphic', 'untitled']);
const SKIP = new Set(['script', 'style', 'template', 'noscript', 'head', 'meta', 'link', 'title', 'base', 'datalist', 'option', 'optgroup', 'source', 'track']);
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'li', 'dd', 'dt', 'dl', 'td', 'th', 'tr', 'thead', 'tbody', 'tfoot', 'caption',
  'blockquote', 'pre', 'figure', 'figcaption', 'fieldset', 'legend', 'details', 'summary', 'address', 'hr', 'body', 'html', 'center',
]);
const CONTROLS = new Set(['a', 'button', 'input', 'select', 'textarea', 'summary', 'iframe', 'video', 'audio']);
const WIDGET_ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'option', 'textbox', 'combobox', 'slider']);
const LANDMARK = {
  nav: 'navigation', main: 'main', aside: 'complementary', search: 'search',
  navigation: 'navigation', complementary: 'complementary', banner: 'banner', contentinfo: 'content information', region: 'region', form: 'form',
};

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();
const tagOf = (el) => (el.localName || el.tagName || '').toLowerCase();
const attr = (el, name) => (el.hasAttribute?.(name) ? el.getAttribute(name) : null);

function isHidden(el) {
  const t = tagOf(el);
  if (SKIP.has(t)) return true;
  if (el.hasAttribute('hidden') || attr(el, 'aria-hidden') === 'true') return true;
  if (t === 'input' && (attr(el, 'type') || '').toLowerCase() === 'hidden') return true;
  const style = (attr(el, 'style') || '').replace(/\s+/g, '').toLowerCase();
  return style.includes('display:none') || style.includes('visibility:hidden');
}

/** The text a reader would get from inside an element. */
function contentText(el) {
  const out = [];
  for (const node of el.childNodes) {
    if (node.nodeType === 3) { out.push(node.textContent); continue; }
    if (node.nodeType !== 1 || isHidden(node)) continue;
    const t = tagOf(node);
    if (t === 'img') { out.push(attr(node, 'alt') ?? ''); continue; }
    if (t === 'select' || t === 'textarea' || t === 'input') continue;
    const label = clean(attr(node, 'aria-label'));
    if (label) { out.push(label); continue; }
    if (t === 'svg') { out.push(svgTitle(node)); continue; }
    out.push(contentText(node));
  }
  return clean(out.join(' '));
}

function svgTitle(svg) {
  for (const c of svg.childNodes) if (c.nodeType === 1 && tagOf(c) === 'title') return clean(c.textContent);
  return '';
}

/** Name given by ARIA attributes, which win over everything else. */
function ariaName(el, doc) {
  const ids = clean(attr(el, 'aria-labelledby'));
  if (ids) {
    const text = clean(ids.split(' ').map((id) => { const n = doc.getElementById(id); return n ? contentText(n) : ''; }).join(' '));
    if (text) return { name: text, from: 'aria-labelledby' };
  }
  const label = clean(attr(el, 'aria-label'));
  return label ? { name: label, from: 'aria-label' } : null;
}

function labelOf(el, doc) {
  const id = attr(el, 'id');
  if (id) {
    for (const l of doc.querySelectorAll('label')) {
      if (attr(l, 'for') === id) { const t = contentText(l); if (t) return t; }
    }
  }
  const wrap = el.closest ? el.closest('label') : null;
  return wrap ? contentText(wrap) : '';
}

function fieldName(el, doc) {
  const aria = ariaName(el, doc);
  if (aria) return aria;
  const label = labelOf(el, doc);
  if (label) return { name: label, from: 'label' };
  const title = clean(attr(el, 'title'));
  if (title) return { name: title, from: 'title' };
  const ph = clean(attr(el, 'placeholder'));
  if (ph) return { name: ph, from: 'placeholder' };
  return null;
}

const fileOf = (url) => {
  const u = clean(url);
  if (!u || u.startsWith('data:')) return W('unlabelled');
  const last = u.split(/[?#]/)[0].split('/').filter(Boolean).pop() || u;
  return last.length > 40 ? `${last.slice(0, 40)}…` : last;
};

/** A short CSS path to an element, at most three levels, for "where is it". */
function selectorOf(el) {
  const parts = [];
  for (let n = el; n && n.nodeType === 1 && parts.length < 3; n = n.parentNode) {
    const t = tagOf(n);
    if (t === 'html' || t === 'body') break;
    const id = attr(n, 'id');
    if (id && /^[A-Za-z][\w-]*$/.test(id)) { parts.unshift(`${t}#${id}`); break; }
    const cls = clean(attr(n, 'class')).split(' ').filter((c) => /^[A-Za-z][\w-]*$/.test(c)).slice(0, 2).map((c) => `.${c}`).join('');
    let nth = '';
    if (!cls && n.parentNode?.childNodes) {
      const same = [...n.parentNode.childNodes].filter((c) => c.nodeType === 1 && tagOf(c) === t);
      if (same.length > 1) nth = `:nth-of-type(${same.indexOf(n) + 1})`;
    }
    parts.unshift(`${t}${cls}${nth}`);
  }
  return parts.join(' > ');
}

/** The element's own opening tag, shortened, so a developer can search for it. */
function snippetOf(el) {
  const t = tagOf(el);
  const attrs = [...(el.attributes || [])]
    .filter((a) => !/^data-sunai/.test(a.name))
    .map((a) => { const name = a.name.replace(/^data-on-/, 'on'); const v = a.value.length > 40 ? `${a.value.slice(0, 40)}…` : a.value; return v === '' ? name : `${name}="${v}"`; })
    .join(' ');
  const open = `<${t}${attrs ? ` ${attrs}` : ''}>`;
  return open.length > 160 ? `${open.slice(0, 159)}…` : open;
}

const INTERACTIVE = 'a[href], button, input, select, textarea, [tabindex], [role=button], [role=link]';
const hasClick = (el) => el.hasAttribute('onclick') || el.hasAttribute('data-on-click');

const isFocusable = (el) => {
  const ti = attr(el, 'tabindex');
  if (ti !== null && Number(ti) < 0) return false;
  if (el.hasAttribute('disabled')) return false;
  const t = tagOf(el);
  if (t === 'a') return el.hasAttribute('href');
  if (CONTROLS.has(t)) return true;
  return ti !== null;
};

/**
 * Listen to a document.
 * Tags each announced element with data-sunai="<index>" so a preview can
 * point at it. Returns { title, lang, items, issues, tabOrder, stats }.
 */
export function listen(doc) {
  const items = [];
  const issues = [];
  const headingLevels = [];
  let buf = [];
  let bufEl = null;
  let hasMain = false;

  const mark = (el, i) => {
    if (!el || !el.setAttribute) return;
    const had = attr(el, 'data-sunai');
    el.setAttribute('data-sunai', had ? `${had} ${i}` : String(i));
  };
  const flush = () => {
    const text = clean(buf.join(' ')).replace(/^[.,;:]\s*/, '');
    const el = bufEl;
    buf = []; bufEl = null;
    if (!/[\p{L}\p{N}]/u.test(text)) return; // nothing but punctuation
    mark(el, items.length);
    items.push({ i: items.length, kind: 'text', say: text, t: [text], flags: [], focusable: false });
  };
  const push = (el, kind, parts, extra = {}) => {
    flush();
    const t = parts.filter((x) => x !== '' && x !== null && x !== undefined && x !== false);
    const item = { i: items.length, kind, t, flags: [], focusable: false, ...extra };
    item.say = phrase(item, 'en');
    mark(el, item.i);
    if (el) { item.sel = selectorOf(el); item.html = snippetOf(el); }
    items.push(item);
    if (el && item.focusable) {
      const ti = Number(attr(el, 'tabindex'));
      if (ti > 0) { item.tabindex = ti; flag(item, 'tabindex-positive'); }
    }
    return item;
  };
  const flag = (item, rule, detail = '') => {
    issues.push({ rule, item: item ? item.i : null, detail });
    if (item) item.flags.push(rule);
  };

  const explicitRole = (el) => clean(attr(el, 'role')).toLowerCase().split(' ')[0] || '';

  function walk(el) {
    const closed = tagOf(el) === 'details' && !el.hasAttribute('open');
    for (const node of el.childNodes) {
      // A closed <details> shows only its summary.
      if (closed && !(node.nodeType === 1 && tagOf(node) === 'summary')) continue;
      if (node.nodeType === 3) {
        if (clean(node.textContent)) { buf.push(node.textContent); bufEl ??= el; }
      } else if (node.nodeType === 1) visit(node);
    }
  }

  function visit(el) {
    if (isHidden(el)) return;
    const t = tagOf(el);
    const role = explicitRole(el);
    if (role === 'presentation' || role === 'none') { if (t !== 'img' && t !== 'svg') walk(el); return; }

    // Something made clickable with script but never made reachable.
    const bareAnchor = t === 'a' && !el.hasAttribute('href');
    if (hasClick(el) && (bareAnchor || !CONTROLS.has(t)) && !WIDGET_ROLES.has(role) && attr(el, 'tabindex') === null
      && !el.querySelector(INTERACTIVE) && contentText(el).length <= 80) {
      const text = contentText(el);
      const item = push(el, 'fake', [text || W('unlabelled')], { name: text });
      flag(item, 'fake-button', text);
      return;
    }

    const hLevel = /^h[1-6]$/.test(t) ? Number(t[1]) : role === 'heading' ? Number(attr(el, 'aria-level')) || 2 : 0;
    if (hLevel) {
      const name = ariaName(el, doc)?.name || contentText(el);
      const item = push(el, 'heading', [W('heading', hLevel), name], { name, level: hLevel });
      headingLevels.push({ level: hLevel, item });
      if (!name) flag(item, 'empty-heading');
      return;
    }

    if ((t === 'a' && el.hasAttribute('href')) || role === 'link') {
      const name = ariaName(el, doc)?.name || contentText(el) || clean(attr(el, 'title'));
      const item = push(el, 'link', [W('link'), name || fileOf(attr(el, 'href'))], { name, focusable: isFocusable(el) });
      if (!name) flag(item, 'link-no-name', attr(el, 'href') || '');
      else if (VAGUE.has(name.toLowerCase().replace(/[.!»›>→\s]+$/u, ''))) flag(item, 'link-vague', name);
      return;
    }

    const inputType = t === 'input' ? (attr(el, 'type') || 'text').toLowerCase() : '';
    const isButton = t === 'button' || t === 'summary' || role === 'button' || ['button', 'submit', 'reset', 'image'].includes(inputType);
    if (isButton) {
      const name = ariaName(el, doc)?.name
        || (t === 'input' ? clean(attr(el, 'value')) || clean(attr(el, 'alt')) || (inputType === 'submit' ? 'Submit' : inputType === 'reset' ? 'Reset' : '') : contentText(el))
        || clean(attr(el, 'title'));
      const off = el.hasAttribute('disabled') || attr(el, 'aria-disabled') === 'true';
      const item = push(el, 'button', [name, W('button'), off && W('unavailable')], { name, focusable: isFocusable(el) });
      if (!name) flag(item, 'button-no-name');
      if (role === 'button' && !CONTROLS.has(t) && attr(el, 'tabindex') === null) flag(item, 'no-keyboard', name);
      return;
    }

    if (t === 'input' || t === 'select' || t === 'textarea' || ['textbox', 'checkbox', 'radio', 'switch', 'combobox', 'slider'].includes(role)) {
      const named = fieldName(el, doc);
      const name = named?.name || '';
      let what = [W('edit')];
      if (t === 'select' || role === 'combobox') {
        const chosen = [...el.querySelectorAll('option')].find((o) => o.hasAttribute('selected')) || el.querySelector('option');
        what = [W('combo'), chosen ? clean(chosen.textContent) : ''];
      } else if (t === 'textarea') what = [W('editmulti')];
      else if (inputType === 'checkbox' || role === 'checkbox' || role === 'switch') what = [W('checkbox'), W(el.hasAttribute('checked') || attr(el, 'aria-checked') === 'true' ? 'checked' : 'notchecked')];
      else if (inputType === 'radio' || role === 'radio') what = [W('radio'), W(el.hasAttribute('checked') || attr(el, 'aria-checked') === 'true' ? 'selected' : 'notselected')];
      else if (inputType === 'range' || role === 'slider') what = [W('slider')];
      else if (inputType === 'password') what = [W('password')];
      else if (inputType === 'file') what = [W('file')];
      else if (inputType === 'date') what = [W('date')];
      const required = el.hasAttribute('required') || attr(el, 'aria-required') === 'true';
      const radioGroup = inputType === 'radio' && attr(el, 'name') ? `radio:${attr(el, 'name')}` : undefined;
      const item = push(el, 'field', [name, ...what, required && W('required')], { name, focusable: isFocusable(el), radioGroup });
      if (!named) flag(item, 'field-no-label');
      else if (named.from === 'placeholder') flag(item, 'field-placeholder-only', name);
      return;
    }

    if (t === 'img' || role === 'img') {
      const aria = ariaName(el, doc)?.name;
      const alt = attr(el, 'alt');
      if (!aria && alt !== null && clean(alt) === '') return; // marked as decoration
      const name = aria || clean(alt) || (t === 'svg' ? svgTitle(el) : '') || clean(attr(el, 'title'));
      const item = push(el, 'image', [W('image'), name || fileOf(attr(el, 'src'))], { name });
      if (!name) flag(item, 'img-no-alt', fileOf(attr(el, 'src')));
      else if (POINTLESS_ALT.has(name.toLowerCase()) || /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(name)) flag(item, 'img-bad-alt', name);
      return;
    }

    if (t === 'svg') {
      const name = ariaName(el, doc)?.name || svgTitle(el);
      if (name) push(el, 'image', [W('image'), name], { name });
      return;
    }

    if (t === 'iframe') {
      const name = ariaName(el, doc)?.name || clean(attr(el, 'title'));
      const item = push(el, 'frame', [W('frame'), name], { name, focusable: true });
      if (!name) flag(item, 'frame-no-title', fileOf(attr(el, 'src')));
      return;
    }

    if (t === 'video' || t === 'audio') {
      const name = ariaName(el, doc)?.name || clean(attr(el, 'title'));
      const item = push(el, 'media', [name, W(t)], { name, focusable: el.hasAttribute('controls') });
      if (el.hasAttribute('autoplay') && !el.hasAttribute('muted')) flag(item, 'autoplay');
      if (t === 'video' && ![...el.querySelectorAll('track')].some((k) => ['captions', 'subtitles'].includes((attr(k, 'kind') || 'subtitles').toLowerCase()))) flag(item, 'video-no-captions');
      return;
    }

    if (t === 'label') {
      const inside = [...el.querySelectorAll('input, select, textarea, button')];
      const forId = attr(el, 'for');
      const target = forId ? doc.getElementById(forId) : null;
      // A label that names a control is spoken as that control's name, not twice.
      // A label attached to nothing is just text, and is read as text.
      if (!inside.length && !target) { flush(); walk(el); flush(); return; }
      for (const c of inside) visit(c);
      return;
    }

    let landmark = LANDMARK[role] || (role ? '' : LANDMARK[t]) || '';
    if (!role && (t === 'header' || t === 'footer') && !(el.parentNode?.closest?.('article, section, main, aside, nav'))) {
      landmark = t === 'header' ? 'banner' : 'content information';
    }
    if (!role && (t === 'form' || t === 'section')) landmark = ariaName(el, doc) ? (t === 'form' ? 'form' : 'region') : '';
    if (landmark) {
      if (landmark === 'main') hasMain = true;
      const name = ariaName(el, doc)?.name;
      push(el, 'landmark', [name, W('landmark', landmark)], { name });
      walk(el); flush();
      return;
    }

    if (t === 'ul' || t === 'ol' || role === 'list') {
      const count = [...el.childNodes].filter((c) => c.nodeType === 1 && tagOf(c) === 'li' && !isHidden(c)).length;
      if (count) push(el, 'list', [W('list', count)]);
      walk(el); flush();
      return;
    }

    if (t === 'table') {
      const rows = [...el.querySelectorAll('tr')];
      const cols = rows.reduce((m, r) => Math.max(m, [...r.childNodes].filter((c) => c.nodeType === 1 && /^t[dh]$/.test(tagOf(c))).length), 0);
      const item = push(el, 'table', [W('table', rows.length, cols)]);
      if (rows.length > 1 && !el.querySelector('th')) flag(item, 'table-no-headers');
      walk(el); flush();
      return;
    }

    if (BLOCK.has(t)) { flush(); walk(el); flush(); return; }
    walk(el);
  }

  // The page itself is announced first.
  const root = doc.documentElement;
  const title = clean(doc.querySelector('title')?.textContent);
  const lang = clean(root ? attr(root, 'lang') : '');
  const page = push(null, 'page', [title || W('untitled')], { name: title });
  if (!title) flag(page, 'page-no-title');
  if (!lang) flag(page, 'page-no-lang');

  const body = doc.body || doc.querySelector('body') || root;
  if (body) { walk(body); flush(); }

  if (items.length > 4) {
    if (headingLevels.length === 0) flag(page, 'page-no-headings');
    else {
      if (!headingLevels.some((h) => h.level === 1)) flag(page, 'page-no-h1');
      for (let k = 1; k < headingLevels.length; k++) {
        const jump = headingLevels[k].level - headingLevels[k - 1].level;
        if (jump > 1) flag(headingLevels[k].item, 'heading-skip', `level ${headingLevels[k - 1].level} to level ${headingLevels[k].level}`);
      }
    }
    if (!hasMain) flag(page, 'page-no-main');
  }

  // What the Tab key visits: forced order first, then the order in the markup.
  const seenRadio = new Set();
  const focusable = items.filter((it) => {
    if (!it.focusable) return false;
    if (it.radioGroup) { if (seenRadio.has(it.radioGroup)) return false; seenRadio.add(it.radioGroup); }
    return true;
  });
  const tabOrder = [
    ...focusable.filter((it) => it.tabindex > 0).sort((a, b) => a.tabindex - b.tabindex || a.i - b.i),
    ...focusable.filter((it) => !(it.tabindex > 0)),
  ].map((it) => it.i);

  return { title, lang, items, issues, tabOrder, stats: summarise(items, issues) };
}

// ── the reader's own words, per language ──
// An item is a list of parts: plain strings come from the page and are read
// as they are; { k, a } parts are the reader's words and are translated.

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const LANGS = {
  en: {
    label: 'English', voice: ['en-IN', 'en-GB', 'en-US', 'en'],
    link: 'link', button: 'button', unavailable: 'unavailable', image: 'image', frame: 'frame', video: 'video', audio: 'audio',
    edit: 'edit text', editmulti: 'edit text, multiple lines', combo: 'combo box', checkbox: 'checkbox', checked: 'checked', notchecked: 'not checked',
    radio: 'radio button', selected: 'selected', notselected: 'not selected', slider: 'slider', password: 'password edit text',
    file: 'file upload button', date: 'date edit text', required: 'required', untitled: 'untitled document', unlabelled: 'unlabelled',
    heading: (n) => `heading level ${n}`,
    list: (n) => `list, ${plural(n, 'item', 'items')}`,
    table: (r, c) => `table, ${plural(r, 'row', 'rows')}, ${plural(c, 'column', 'columns')}`,
    landmark: (name) => `${name} landmark`,
  },
  hi: {
    label: 'हिन्दी', voice: ['hi-IN', 'hi'],
    link: 'लिंक', button: 'बटन', unavailable: 'अनुपलब्ध', image: 'चित्र', frame: 'फ़्रेम', video: 'वीडियो', audio: 'ऑडियो',
    edit: 'संपादन बॉक्स', editmulti: 'संपादन बॉक्स, कई पंक्तियाँ', combo: 'कॉम्बो बॉक्स', checkbox: 'चेकबॉक्स', checked: 'चुना हुआ', notchecked: 'नहीं चुना गया',
    radio: 'रेडियो बटन', selected: 'चयनित', notselected: 'चयनित नहीं', slider: 'स्लाइडर', password: 'पासवर्ड संपादन बॉक्स',
    file: 'फ़ाइल अपलोड बटन', date: 'तारीख संपादन बॉक्स', required: 'आवश्यक', untitled: 'बिना शीर्षक का दस्तावेज़', unlabelled: 'बिना लेबल',
    heading: (n) => `शीर्षक स्तर ${n}`,
    list: (n) => `सूची, ${n} आइटम`,
    table: (r, c) => `तालिका, ${r} पंक्तियाँ, ${c} कॉलम`,
    landmark: (name) => `${({ navigation: 'नेविगेशन', main: 'मुख्य', banner: 'बैनर', 'content information': 'सामग्री जानकारी', complementary: 'पूरक', search: 'खोज', region: 'क्षेत्र', form: 'फ़ॉर्म' })[name] || name} लैंडमार्क`,
  },
  es: {
    label: 'Español', voice: ['es-ES', 'es-MX', 'es-US', 'es'],
    link: 'enlace', button: 'botón', unavailable: 'no disponible', image: 'imagen', frame: 'marco', video: 'vídeo', audio: 'audio',
    edit: 'cuadro de edición', editmulti: 'cuadro de edición, varias líneas', combo: 'cuadro combinado', checkbox: 'casilla de verificación', checked: 'marcada', notchecked: 'no marcada',
    radio: 'botón de opción', selected: 'seleccionado', notselected: 'no seleccionado', slider: 'deslizador', password: 'cuadro de edición de contraseña',
    file: 'botón para subir archivo', date: 'cuadro de edición de fecha', required: 'obligatorio', untitled: 'documento sin título', unlabelled: 'sin etiqueta',
    heading: (n) => `encabezado de nivel ${n}`,
    list: (n) => `lista, ${plural(n, 'elemento', 'elementos')}`,
    table: (r, c) => `tabla, ${plural(r, 'fila', 'filas')}, ${plural(c, 'columna', 'columnas')}`,
    landmark: (name) => `región de ${({ navigation: 'navegación', main: 'contenido principal', banner: 'cabecera', 'content information': 'información del sitio', complementary: 'contenido complementario', search: 'búsqueda', region: 'sección', form: 'formulario' })[name] || name}`,
  },
};

const W = (k, ...a) => ({ k, a });

/** The words for one item in the given language. */
export function phrase(item, lang = 'en') {
  const d = LANGS[lang] || LANGS.en;
  return (item.t || [item.say]).map((part) => {
    if (typeof part === 'string') return part;
    const word = d[part.k] ?? LANGS.en[part.k];
    return typeof word === 'function' ? word(...part.a) : word;
  }).join(', ');
}

const NEEDS_NAME = new Set(['link', 'button', 'field', 'image', 'frame', 'fake']);

/** Counts used for the verdict. */
export function summarise(items, issues) {
  const controls = items.filter((it) => NEEDS_NAME.has(it.kind));
  const broken = controls.filter((it) => it.flags.some((f) => RULES[f].sev !== 'minor'));
  const bySeverity = { blocker: 0, serious: 0, minor: 0 };
  for (const issue of issues) bySeverity[RULES[issue.rule].sev] += 1;
  return {
    announced: items.length,
    controls: controls.length,
    clear: controls.length - broken.length,
    unreachable: items.filter((it) => it.flags.includes('fake-button') || it.flags.includes('no-keyboard')).length,
    headings: items.filter((it) => it.kind === 'heading').length,
    bySeverity,
    total: issues.length,
  };
}

/** Issues grouped by rule, worst first, for display and for the report. */
export function groupIssues(issues) {
  const groups = new Map();
  for (const issue of issues) {
    if (!groups.has(issue.rule)) groups.set(issue.rule, { rule: issue.rule, ...RULES[issue.rule], hits: [] });
    groups.get(issue.rule).hits.push(issue);
  }
  return [...groups.values()].sort((a, b) => SEVERITY.indexOf(a.sev) - SEVERITY.indexOf(b.sev) || b.hits.length - a.hits.length);
}

/** A plain Markdown report someone can paste into an issue tracker. */
export function toMarkdown(result, source = 'pasted HTML') {
  const { stats, items } = result;
  const lines = [
    `# Sunai report: ${result.title || 'untitled document'}`,
    '',
    `Source: ${source}`,
    '',
    `- ${stats.clear} of ${stats.controls} links, buttons, fields and images make sense when heard`,
    `- ${stats.unreachable} control${stats.unreachable === 1 ? '' : 's'} a keyboard cannot reach`,
    `- ${stats.bySeverity.blocker} blocker, ${stats.bySeverity.serious} serious, ${stats.bySeverity.minor} minor`,
    '',
  ];
  for (const g of groupIssues(result.issues)) {
    lines.push(`## ${g.title} (${g.hits.length}) — ${g.sev}, WCAG ${g.wcag}`, '', g.why, '');
    for (const hit of g.hits.slice(0, 12)) {
      if (hit.item === null) continue;
      const it = items[hit.item];
      lines.push(`- heard as: "${it.say}"${it.sel ? `\n  - where: \`${it.sel}\`` : ''}${it.html ? `\n  - element: \`${it.html}\`` : ''}`);
    }
    if (g.hits.length > 12) lines.push(`- and ${g.hits.length - 12} more`);
    lines.push('', 'Fix:', '', '```html', g.fix, '```', '');
  }
  lines.push('Sunai reads markup only. It is a first check, not a replacement for testing with a real screen reader.');
  return lines.join('\n');
}
