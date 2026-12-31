/* Repair a page for the person using it, without waiting for its developer.

   repair(doc) reads the clues a sighted developer left behind (a placeholder,
   the name of a click handler, where a link goes, the sentence before "click
   here") and writes them where a screen reader looks: aria-label, role,
   tabindex, heading level. Every name it gives is a guess from the page's own
   code. What it cannot guess it leaves alone, so the count stays honest.

   The function is self-contained on purpose: the bookmark runs its source text
   on any website, so it must not use anything defined outside itself. */

export function repair(doc, live = false) {
  const changes = [];
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const attr = (el, n) => el.getAttribute(n);
  const tag = (el) => String(el.tagName || '').toLowerCase();
  const all = (sel, root) => Array.from((root || doc).querySelectorAll(sel));

  const JUNK = new Set(['img', 'image', 'icon', 'btn', 'button', 'div', 'span', 'pic', 'photo', 'dsc', 'file', 'untitled', 'index', 'input', 'field', 'text', 'txt', 'box', 'item', 'link', 'click', 'handle', 'handler', 'event', 'func', 'main', 'page', 'html', 'php', 'aspx', 'jsp', 'the', 'form', 'frm', 'ctl', 'data', 'value', 'val', 'tmp', 'test', 'new', 'default', 'home', 'www', 'com', 'void', 'javascript', 'return', 'false', 'true', 'null', 'this', 'banner', 'final', 'hero', 'background', 'slide', 'slider', 'thumb', 'thumbnail', 'screenshot', 'scaled', 'copy', 'edited', 'whatsapp', 'screen', 'shot', 'asset', 'assets', 'upload', 'uploads', 'content', 'static', 'media']);
  const ABBR = { usr: 'user', acct: 'account', pwd: 'password', passwd: 'password', qty: 'quantity', addr: 'address', tel: 'phone', dob: 'date of birth', fname: 'first name', lname: 'last name', pname: 'passenger name', uname: 'user name', srch: 'search', msg: 'message', desc: 'description', num: 'number', amt: 'amount', pnr: 'PNR', otp: 'OTP', dest: 'destination', src: 'from', dst: 'to', cal: 'calendar', nav: 'navigation', info: 'information', prev: 'previous', del: 'delete', faq: 'FAQ', no: 'number' };
  const ICON = { calendar: 'Open calendar', datepicker: 'Open calendar', swap: 'Swap', exchange: 'Swap', search: 'Search', magnify: 'Search', close: 'Close', dismiss: 'Close', times: 'Close', menu: 'Menu', hamburger: 'Menu', bars: 'Menu', cart: 'Cart', basket: 'Cart', bag: 'Cart', user: 'Account', account: 'Account', profile: 'Account', avatar: 'Account', share: 'Share', heart: 'Like', like: 'Like', favorite: 'Favourite', wishlist: 'Wishlist', play: 'Play', pause: 'Pause', next: 'Next', prev: 'Previous', previous: 'Previous', back: 'Back', download: 'Download', upload: 'Upload', trash: 'Delete', delete: 'Delete', remove: 'Remove', edit: 'Edit', pencil: 'Edit', settings: 'Settings', gear: 'Settings', cog: 'Settings', filter: 'Filter', sort: 'Sort', help: 'Help', login: 'Log in', signin: 'Log in', logout: 'Log out', plus: 'Add', add: 'Add', minus: 'Remove', send: 'Send', print: 'Print', copy: 'Copy', refresh: 'Refresh', reload: 'Refresh', bell: 'Notifications', notification: 'Notifications', mail: 'Email', email: 'Email', phone: 'Phone', call: 'Call', location: 'Location', map: 'Map', star: 'Rate', logo: 'Logo', facebook: 'Facebook', twitter: 'Twitter', instagram: 'Instagram', youtube: 'YouTube', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', mic: 'Microphone', camera: 'Camera', attach: 'Attach a file', expand: 'Expand', collapse: 'Collapse', info: 'Information' };
  const VAGUE = new Set(['click here', 'here', 'read more', 'more', 'learn more', 'details', 'view', 'view more', 'see more', 'link', 'this', 'go', 'continue', 'know more', 'more info', 'click']);
  const TYPE = { email: 'Email', tel: 'Phone number', password: 'Password', search: 'Search', url: 'Web address', date: 'Date', time: 'Time', number: 'Number', file: 'Choose a file' };

  const tokens = (s) => clean(String(s || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[^A-Za-z]+/g, ' ')).toLowerCase().split(' ').filter(Boolean);
  const words = (s) => {
    const out = [];
    for (const raw of tokens(s)) {
      const t = Object.prototype.hasOwnProperty.call(ABBR, raw) ? ABBR[raw] : raw;
      if (JUNK.has(raw) || t.length < 3 || !/[aeiouAEIOU]/.test(t)) continue;
      out.push(t);
    }
    return out;
  };
  const human = (s) => { const w = words(s).slice(0, 4).join(' '); return w ? w[0].toUpperCase() + w.slice(1) : ''; };
  const icon = (...sources) => { for (const s of sources) for (const t of tokens(s)) if (Object.prototype.hasOwnProperty.call(ICON, t)) return ICON[t]; return ''; };
  const lastPart = (url) => {
    const u = clean(url);
    if (!u || u[0] === '#' || /^(data|javascript|mailto|tel):/i.test(u)) return '';
    const parts = u.split(/[?#]/)[0].split('/').filter(Boolean);
    const last = parts.length ? parts[parts.length - 1] : '';
    return /^[\w-]+\.[a-z]{2,}$/i.test(last) && parts.length <= 2 && /^https?:/i.test(u) ? '' : last.replace(/\.[a-z0-9]{2,5}$/i, '');
  };
  const fileOf = (img) => attr(img, 'data-file') || lastPart(attr(img, 'src'));
  const handler = (el) => {
    const code = attr(el, 'onclick') || attr(el, 'data-on-click') || '';
    const m = /^\s*(?:return\s+)?(?:[\w$]+\.)*([A-Za-z_$][\w$]*)\s*\(/.exec(code);
    return m ? m[1] : '';
  };
  const hasClick = (el) => el.hasAttribute('onclick') || el.hasAttribute('data-on-click');

  const textOf = (el) => {
    let out = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) out += ` ${n.textContent}`;
      else if (n.nodeType === 1) {
        const t = tag(n);
        if (t === 'script' || t === 'style') continue;
        if (t === 'img') out += ` ${attr(n, 'alt') || ''}`;
        else if (t === 'svg') { const title = all('title', n)[0]; out += ` ${title ? title.textContent : ''}`; }
        else out += ` ${clean(attr(n, 'aria-label')) || textOf(n)}`;
      }
    }
    return clean(out);
  };
  const ariaNamed = (el) => {
    if (clean(attr(el, 'aria-label'))) return true;
    const ids = clean(attr(el, 'aria-labelledby'));
    return !!ids && ids.split(' ').some((id) => { const n = doc.getElementById(id); return n && clean(n.textContent); });
  };
  const labelled = (el) => {
    if (ariaNamed(el) || clean(attr(el, 'title'))) return true;
    const id = attr(el, 'id');
    if (id && all('label').some((l) => attr(l, 'for') === id && clean(l.textContent))) return true;
    const wrap = el.closest('label');
    return !!wrap && !!clean(wrap.textContent);
  };
  const note = (el, type, name, from) => {
    el.setAttribute('data-sunai-fixed', type);
    changes.push({ type, what: tag(el), name, from });
  };
  const CONTROL = 'a[href], button, input, select, textarea, [tabindex], [role=button], [role=link]';

  /* Short text sitting just before (or after) a field is very often its label. */
  const nearText = (el, dir) => {
    let n = el[dir];
    while (n) {
      if (n.nodeType === 3) { const t = clean(n.textContent); if (t) return t.length <= 40 ? t : ''; }
      else if (n.nodeType === 1) {
        const t = tag(n);
        if (t === 'br') { n = n[dir]; continue; }
        if (n.matches(CONTROL) || all(CONTROL, n).length || t === 'img' || t === 'svg') return '';
        const text = clean(n.textContent);
        if (text.length < 2 || text.length > 40) return '';
        /* Inline text beside a field is its label. A block above it is only trusted when it ends in a colon. */
        return ['span', 'label', 'b', 'strong', 'em', 'i', 'small', 'u', 'font', 'dt'].includes(t) || /[:*]$/.test(text) ? text : '';
      }
      n = n[dir];
    }
    return '';
  };
  const tidy = (s) => clean(String(s).replace(/[:*\s]+$/, ''));
  const isCaptcha = (img) => /captcha|securimage|verif/i.test(`${fileOf(img)} ${attr(img, 'class') || ''} ${attr(img, 'id') || ''} ${attr(img, 'src') || ''}`.slice(0, 300));

  /* 1. Form fields. */
  for (const el of all('input, select, textarea')) {
    const type = (attr(el, 'type') || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type) || labelled(el)) continue;
    const boxy = type === 'checkbox' || type === 'radio';
    let name = clean(attr(el, 'placeholder'));
    let from = 'its placeholder';
    if (!name) { name = tidy(nearText(el, boxy ? 'nextSibling' : 'previousSibling')); from = boxy ? 'the text after it' : 'the text before it'; }
    if (!name && el.parentNode && ['td', 'dd'].includes(tag(el.parentNode))) {
      const cell = el.parentNode.previousElementSibling;
      const text = cell ? clean(cell.textContent) : '';
      if (text.length >= 2 && text.length <= 40 && !all(CONTROL, cell).length) { name = tidy(text); from = 'the cell before it'; }
    }
    if (!name && tag(el) === 'select') {
      const first = all('option', el)[0];
      const m = first ? /^\s*(?:-+\s*)?(?:select|choose|pick|all|any)\s+(?:an?\s+|the\s+|your\s+)?(.{2,30}?)\s*-*\s*$/i.exec(first.textContent) : null;
      if (m) { name = m[1][0].toUpperCase() + m[1].slice(1); from = 'its first option'; }
    }
    if (!name) {
      const before = el.previousElementSibling;
      if (before && tag(before) === 'img' && isCaptcha(before)) { name = 'Picture code'; from = 'the picture code beside it'; }
    }
    if (!name) { name = human(attr(el, 'name')) || human(attr(el, 'id')); from = 'its name in the code'; }
    if (!name) { name = human(attr(el, 'autocomplete')); from = 'its autocomplete hint'; }
    if (!name && TYPE[type]) { name = TYPE[type]; from = 'its type'; }
    if (!name) continue;
    el.setAttribute('aria-label', name);
    note(el, 'name', name, from);
  }

  /* 2. Things that are clicked but are not controls: make them real to the keyboard. */
  const reachable = [];
  for (const el of all('[onclick], [data-on-click]')) {
    const t = tag(el);
    const native = ['button', 'input', 'select', 'textarea', 'summary', 'label', 'body', 'html'].includes(t) || (t === 'a' && el.hasAttribute('href'));
    if (native || attr(el, 'role') || attr(el, 'tabindex') !== null) continue;
    if (all(CONTROL, el).length || clean(el.textContent).length > 80) continue;
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    reachable.push(el);
    note(el, 'reach', textOf(el), 'it could be clicked but not reached by keyboard');
  }
  for (const el of all('[role=button]')) {
    if (['button', 'a', 'input', 'summary'].includes(tag(el)) || attr(el, 'tabindex') !== null) continue;
    el.setAttribute('tabindex', '0');
    reachable.push(el);
    note(el, 'reach', textOf(el), 'it was a button the Tab key skipped');
  }
  for (const el of all('[tabindex]')) {
    if (Number(attr(el, 'tabindex')) > 0) { el.setAttribute('tabindex', '0'); note(el, 'order', textOf(el), 'it jumped the Tab order'); }
  }
  if (live) {
    for (const el of reachable) {
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
    }
  }

  /* 3. Buttons and links with no name, and links that only say "click here". */
  for (const el of all('button, a[href], [role=button], [role=link], input[type=button], input[type=submit], input[type=image]')) {
    if (ariaNamed(el)) continue;
    const t = tag(el);
    const own = t === 'input' ? clean(attr(el, 'value') || attr(el, 'alt')) || (attr(el, 'type') === 'submit' ? 'Submit' : '') : textOf(el) || clean(attr(el, 'title'));
    const href = t === 'a' ? lastPart(attr(el, 'href')) : '';
    if (own) {
      if (t !== 'a' || !VAGUE.has(own.toLowerCase().replace(/[.!»›>→\s]+$/, ''))) continue;
      let before = '';
      for (let n = el.previousSibling; n; n = n.previousSibling) {
        if (n.nodeType === 1 && !['a', 'span', 'b', 'strong', 'em', 'i', 'u', 'small'].includes(tag(n))) break;
        before = `${n.textContent || ''} ${before}`;
      }
      const sentences = clean(before).split(/(?<=[.!?।])\s+/).filter(Boolean);
      let context = tidy((sentences.pop() || '').replace(/[.!?।]+$/, ''));
      let from = 'the sentence before it';
      if (context.length < 3 || context.length > 70) {
        const first = el.parentNode && el.parentNode.firstElementChild;
        context = first && first !== el && !first.matches(CONTROL) ? tidy(first.textContent) : '';
        from = 'the title above it';
      }
      if (context.length < 3 || context.length > 70) { context = human(href); from = 'where it goes'; }
      if (!context) continue;
      const name = `${own}: ${context}`;
      el.setAttribute('aria-label', name);
      note(el, 'name', name, from);
      continue;
    }
    const inner = all('img, svg, i, use', el);
    let name = icon(attr(el, 'class'), attr(el, 'id'), attr(el, 'data-icon'), attr(el, 'name'), ...inner.map((n) => `${attr(n, 'class') || ''} ${attr(n, 'href') || ''} ${attr(n, 'xlink:href') || ''} ${attr(n, 'data-icon') || ''} ${tag(n) === 'img' ? fileOf(n) : ''}`));
    let from = 'the name of its icon';
    if (!name) { name = human(handler(el)); from = 'the name of its click handler'; }
    if (!name) { name = human(href); from = 'where it goes'; }
    if (!name) { const img = inner.find((n) => tag(n) === 'img'); name = img ? human(fileOf(img)) : ''; from = 'the file name of its picture'; }
    if (!name) continue;
    el.setAttribute('aria-label', name);
    for (const img of all('img', el)) if (attr(img, 'alt') === null) img.setAttribute('alt', '');
    note(el, 'name', name, from);
  }

  /* 4. Pictures on their own. */
  for (const img of all('img')) {
    if (attr(img, 'alt') !== null || ariaNamed(img) || img.closest('a, button, [role=button]')) continue;
    let name = '';
    let from = 'its file name';
    if (isCaptcha(img)) { name = 'Picture code. It cannot be read aloud'; from = 'its file name says it is a picture code'; }
    else name = icon(attr(img, 'class'), attr(img, 'id'), fileOf(img)) || human(fileOf(img));
    if (!name) continue;
    img.setAttribute('alt', name);
    note(img, 'name', name, from);
  }

  /* 5. Headings, when the page has none: text that was styled to look like one. */
  if (!all('h1, h2, h3, h4, h5, h6, [role=heading]').length) {
    const view = live && doc.defaultView ? doc.defaultView : null;
    const base = view && doc.body ? parseFloat(view.getComputedStyle(doc.body).fontSize) || 16 : 16;
    let found = 0;
    let top = false;
    for (const el of all('div, p, span, b, strong, td, li')) {
      if (found >= 40) break;
      if (el.children.length || el.closest(CONTROL) || el.closest('[data-sunai-fixed=heading]')) continue;
      const text = clean(el.textContent);
      if (text.length < 2 || text.length > 60 || /[.,;:]$/.test(text)) continue;
      const hint = `${attr(el, 'class') || ''} ${attr(el, 'id') || ''}`;
      const big = /(^|[\s_-])(title|heading|headline|header|hdr|big|h1|hero)([\s_-]|$)/i.test(hint);
      const sub = /(^|[\s_-])(sub|subtitle|subheading|section|h2|h3|caption|legend)([\s_-]|$)/i.test(hint);
      let level = big ? 1 : sub ? 2 : 0;
      if (!level && view) {
        const cs = view.getComputedStyle(el);
        const size = parseFloat(cs.fontSize) || base;
        const bold = (parseInt(cs.fontWeight, 10) || 400) >= 600;
        if (cs.display !== 'inline' && (size >= base * 1.45 || (bold && size >= base * 1.15))) level = size >= base * 1.45 ? 1 : 2;
      }
      if (!level) continue;
      if (level === 1 && top) level = 2;
      if (level === 1) top = true;
      el.setAttribute('role', 'heading');
      el.setAttribute('aria-level', String(level));
      found += 1;
      note(el, 'heading', text, 'it was styled to look like a heading');
    }
  }

  /* 6. A page title, so the tab and the first thing read are not blank. */
  if (!clean(doc.title)) {
    const h = all('h1, [role=heading]')[0];
    const text = h ? clean(h.textContent) : '';
    if (text) {
      if (live) doc.title = text;
      else {
        let t = all('title')[0];
        if (!t && doc.head) { t = doc.createElement('title'); doc.head.appendChild(t); }
        if (t) t.textContent = text;
      }
      changes.push({ type: 'title', what: 'title', name: text, from: 'the first heading' });
    }
  }

  return changes;
}

/** Counts by kind, for one sentence of summary. */
export function tally(changes) {
  const n = (type) => changes.filter((c) => c.type === type).length;
  return { names: n('name'), reach: n('reach') + n('order'), headings: n('heading'), title: n('title'), total: changes.length };
}

/** The bookmark: runs the repair on whatever page it is clicked on. */
export function repairBookmark() {
  const after = `(c)=>{const n=(t)=>c.filter(x=>x.type===t).length,d=document,o=d.getElementById('sunai-note');if(o)o.remove();const b=d.createElement('div');b.id='sunai-note';b.setAttribute('role','status');b.setAttribute('aria-live','polite');b.style.cssText='position:fixed;left:12px;bottom:12px;z-index:2147483647;max-width:420px;background:#0c0c0b;color:#ffd21f;font:700 16px/1.4 system-ui,sans-serif;padding:14px 16px;border:3px solid #ffd21f';d.body.appendChild(b);setTimeout(()=>{b.textContent=c.length?'Sunai repaired '+c.length+' things on this page: '+n('name')+' names, '+(n('reach')+n('order'))+' made reachable by keyboard, '+n('heading')+' headings. The names are guesses from the page code.':'Sunai found nothing it could repair on this page.'},150);setTimeout(()=>b.remove(),20000)}`;
  return `javascript:${encodeURIComponent(`(()=>{try{(${after})((${repair.toString()})(document,true))}catch(e){alert('Sunai could not repair this page: '+e.message)}})()`)}`;
}
