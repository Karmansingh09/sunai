import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { listen, groupIssues, toMarkdown, RULES } from '../site/lib/engine.js';
import { SAMPLES, withFileNames } from '../site/lib/samples.js';

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const hear = (body, head = '<title>T</title>', lang = ' lang="en"') => listen(parse(`<!doctype html><html${lang}><head>${head}</head><body>${body}</body></html>`));
const says = (r) => r.items.map((i) => i.say);
const rules = (r) => r.issues.map((i) => i.rule);

test('page title is announced first; missing title and language are reported', () => {
  assert.equal(hear('<p>Hi</p>').items[0].say, 'T');
  const r = hear('<p>Hi</p>', '', '');
  assert.equal(r.items[0].say, 'untitled document');
  assert.ok(rules(r).includes('page-no-title') && rules(r).includes('page-no-lang'));
});

test('headings, links and text are spoken in document order', () => {
  const r = hear('<h1>Fares</h1><p>See the <a href="/t">fare table</a> first.</p>');
  assert.deepEqual(says(r), ['T', 'heading level 1, Fares', 'See the', 'link, fare table', 'first.']);
});

test('icon-only button has no name', () => {
  const r = hear('<button><svg><path d=""/></svg></button>');
  assert.equal(r.items[1].say, 'button');
  assert.deepEqual(rules(r), ['button-no-name']);
});

test('button takes its name from aria-label, text, or an image description', () => {
  assert.equal(hear('<button aria-label="Close">x</button>').items[1].say, 'Close, button');
  assert.equal(hear('<button>Pay now</button>').items[1].say, 'Pay now, button');
  assert.equal(hear('<button><img src="a.png" alt="Search"></button>').items[1].say, 'Search, button');
  assert.equal(hear('<input type="submit">').items[1].say, 'Submit, button');
});

test('field labels: for/id, wrapping label, aria-labelledby; label text is not read twice', () => {
  const a = hear('<label for="e">Email</label><input id="e" type="email" required>');
  assert.deepEqual(says(a), ['T', 'Email, edit text, required']);
  const b = hear('<label>Age <input></label>');
  assert.deepEqual(says(b), ['T', 'Age, edit text']);
  const c = hear('<span id="x">Mobile number</span><input aria-labelledby="x">');
  assert.equal(c.items.at(-1).say, 'Mobile number, edit text');
  assert.deepEqual(rules(a).concat(rules(b), rules(c)), []);
});

test('field with nothing is a blocker; placeholder alone is flagged but used', () => {
  assert.deepEqual(rules(hear('<input type="text">')), ['field-no-label']);
  const r = hear('<input placeholder="From">');
  assert.equal(r.items[1].say, 'From, edit text');
  assert.deepEqual(rules(r), ['field-placeholder-only']);
});

test('checkbox, radio, select and password are described by type and state', () => {
  const r = hear('<label><input type="checkbox" checked> Tatkal</label><label><input type="radio"> Lower berth</label>'
    + '<select aria-label="Class"><option>Sleeper</option><option selected>AC 3 tier</option></select><input type="password" aria-label="Password">');
  assert.deepEqual(says(r).slice(1), ['Tatkal, checkbox, checked', 'Lower berth, radio button, not selected', 'Class, combo box, AC 3 tier', 'Password, password edit text']);
});

test('images: missing alt reads the file name, empty alt is skipped, pointless alt is flagged', () => {
  const r = hear('<img src="/img/IMG_0042.png"><img src="d.png" alt=""><img src="b.png" alt="banner_2.jpg"><img src="c.png" alt="Brass diya set">');
  assert.deepEqual(says(r).slice(1), ['image, IMG_0042.png', 'image, banner_2.jpg', 'image, Brass diya set']);
  assert.deepEqual(rules(r), ['img-no-alt', 'img-bad-alt']);
});

test('links: image-only link falls back to the address; vague text is flagged', () => {
  const r = hear('<a href="/account/profile.html"><img src="u.png"></a><a href="/r">Click here</a><a href="/s">Refund rules</a>');
  assert.deepEqual(says(r).slice(1), ['link, profile.html', 'link, Click here', 'link, Refund rules']);
  assert.deepEqual(rules(r), ['link-no-name', 'link-vague']);
});

test('a div with onclick is plain text to the reader and absent from the tab order', () => {
  const r = hear('<div onclick="go()">Search trains</div><button>Reset</button>');
  assert.equal(r.items[1].kind, 'fake');
  assert.deepEqual(rules(r), ['fake-button']);
  assert.deepEqual(r.tabOrder.map((i) => r.items[i].say), ['Reset, button']);
});

test('role=button without tabindex is announced but not reachable', () => {
  const r = hear('<div role="button">Add to cart</div><div role="button" tabindex="0">Buy</div>');
  assert.deepEqual(says(r).slice(1), ['Add to cart, button', 'Buy, button']);
  assert.deepEqual(rules(r), ['no-keyboard']);
  assert.deepEqual(r.tabOrder.map((i) => r.items[i].say), ['Buy, button']);
});

test('tab order puts positive tabindex first and drops tabindex=-1', () => {
  const r = hear('<a href="/a">A</a><a href="/b" tabindex="3">B</a><button tabindex="-1">C</button><a href="/d">D</a>');
  assert.deepEqual(r.tabOrder.map((i) => r.items[i].name), ['B', 'A', 'D']);
  assert.ok(rules(r).includes('tabindex-positive'));
});

test('hidden content is not read', () => {
  const r = hear('<p hidden>a</p><p aria-hidden="true">b</p><p style="display: none">c</p><input type="hidden" name="t"><script>x()</script><p>d</p>');
  assert.deepEqual(says(r), ['T', 'd']);
});

test('landmarks, lists and tables are announced', () => {
  const r = hear('<nav aria-label="Main"><ul><li><a href="/">Home</a></li><li><a href="/h">Help</a></li></ul></nav>'
    + '<main><table><tr><td>Metro</td><td>2 days</td></tr><tr><td>Town</td><td>5 days</td></tr></table></main>');
  assert.deepEqual(says(r).slice(1, 5), ['Main, navigation landmark', 'list, 2 items', 'link, Home', 'link, Help']);
  assert.ok(says(r).includes('main landmark') && says(r).includes('table, 2 rows, 2 columns'));
  assert.ok(rules(r).includes('table-no-headers'));
});

test('heading structure: none, no h1, skipped levels, empty heading', () => {
  const filler = '<p>a</p><p>b</p><p>c</p><p>d</p>';
  assert.ok(rules(hear(filler)).includes('page-no-headings'));
  const r = hear(`<h2>One</h2><h5>Two</h5><h3></h3>${filler}`);
  assert.ok(['page-no-h1', 'heading-skip', 'empty-heading'].every((x) => rules(r).includes(x)));
});

test('media and frames', () => {
  const r = hear('<video autoplay src="p.mp4"></video><iframe src="https://example.com/map"></iframe><iframe title="Seat map" src="s"></iframe>');
  assert.deepEqual(rules(r), ['autoplay', 'video-no-captions', 'frame-no-title']);
  assert.equal(r.items.at(-1).say, 'frame, Seat map');
});

test('announced elements are tagged so a preview can point at them', () => {
  const doc = parse('<!doctype html><html lang="en"><head><title>T</title></head><body><button>Go</button></body></html>');
  const r = listen(doc);
  assert.equal(doc.querySelector('button').getAttribute('data-sunai'), String(r.items.find((i) => i.kind === 'button').i));
});

test('sample: the broken booking form is mostly unusable, the repaired one is clean', () => {
  const run = (id) => { const doc = parse(SAMPLES.find((s) => s.id === id).html); return withFileNames(doc, listen); };
  const bad = run('rail-broken');
  const good = run('rail-fixed');
  assert.ok(says(bad).includes('image, IMG_0042.png'));
  assert.ok(says(bad).includes('edit text') && says(bad).includes('button') && says(bad).includes('link, Click here'));
  assert.ok(bad.stats.clear < bad.stats.controls / 2, `${bad.stats.clear}/${bad.stats.controls}`);
  assert.ok(bad.stats.bySeverity.blocker >= 5);
  assert.equal(bad.stats.unreachable, 2);
  assert.deepEqual(good.issues, []);
  assert.equal(good.stats.clear, good.stats.controls);
  assert.ok(good.stats.controls >= bad.stats.controls);
});

test('sample: the sale page trips the rules the form does not', () => {
  const doc = parse(SAMPLES.find((s) => s.id === 'sale').html);
  const r = withFileNames(doc, listen);
  for (const rule of ['autoplay', 'tabindex-positive', 'no-keyboard', 'heading-skip', 'empty-heading', 'table-no-headers', 'frame-no-title', 'img-bad-alt']) {
    assert.ok(rules(r).includes(rule), rule);
  }
});

test('issues group worst first and the report lists what was heard', () => {
  const r = hear('<img src="a.png"><button></button><a href="/x">here</a>');
  const groups = groupIssues(r.issues);
  assert.equal(groups[0].sev, 'blocker');
  assert.ok(groups.every((g) => RULES[g.rule]));
  const md = toMarkdown(r);
  assert.ok(md.includes('heard as: "button"') && md.includes('```html'));
});

test('Sunai passes its own check: no blocker or serious problem on its own page', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  const r = listen(parse(html));
  const bad = r.issues.filter((i) => RULES[i.rule].sev !== 'minor').map((i) => `${i.rule}: ${i.item !== null ? r.items[i.item].say : ''}`);
  assert.deepEqual(bad, []);
});

test('the reader speaks other languages; words from the page are left alone', async () => {
  const { phrase, LANGS } = await import('../site/lib/engine.js');
  const r = hear('<h1>Fares</h1><button></button><label>Age <input required></label><a href="/x">Refund rules</a><ul><li>a</li><li>b</li></ul><nav><a href="/">Home</a></nav>');
  const hi = r.items.map((i) => phrase(i, 'hi'));
  assert.deepEqual(hi.slice(1, 5), ['शीर्षक स्तर 1, Fares', 'बटन', 'Age, संपादन बॉक्स, आवश्यक', 'लिंक, Refund rules']);
  assert.ok(hi.includes('सूची, 2 आइटम') && hi.includes('नेविगेशन लैंडमार्क'));
  assert.equal(phrase(r.items[2], 'es'), 'botón');
  assert.deepEqual(r.items.map((i) => phrase(i, 'en')), says(r));
  const keys = Object.keys(LANGS.en);
  for (const [code, d] of Object.entries(LANGS)) assert.deepEqual(keys.filter((k) => !(k in d)), [], code);
});

test('voice commands: English, Hindi and Hinglish map to the same actions', async () => {
  const { parseCommand } = await import('../site/lib/commands.js');
  const c = (t) => { const r = parseCommand(t); return r ? `${r.cmd}${r.arg !== undefined ? `:${r.arg}` : ''}` : null; };
  assert.equal(c('Read this.'), 'play');
  assert.equal(c('पढ़ो'), 'play');
  assert.equal(c('stop'), 'stop');
  assert.equal(c('रुको'), 'stop');
  assert.equal(c('Please stop reading'), 'stop');
  assert.equal(c('next'), 'next');
  assert.equal(c('अगला'), 'next');
  assert.equal(c('go back'), 'prev');
  assert.equal(c('say that again'), 'repeat');
  assert.equal(c('read the headings'), 'mode:headings');
  assert.equal(c('tab key only'), 'mode:tab');
  assert.equal(c('read everything'), 'mode:all');
  assert.equal(c('open the sale page'), 'open:sale');
  assert.equal(c('open the repaired form'), 'open:rail-fixed');
  assert.equal(c('open the train booking form'), 'open:rail-broken');
  assert.equal(c('turn on the screen'), 'screen:on');
  assert.equal(c('faster'), 'speed:1');
  assert.equal(c('dheere'), 'speed:-1');
  assert.equal(c('how many problems'), 'summary');
  assert.equal(c('speak hindi'), 'lang:hi');
  assert.equal(c('what can I say?'), 'help');
  assert.equal(c('book this ticket'), 'cannot');
  assert.equal(c('table tennis'), null);
  assert.equal(c(''), null);
});

test('a clickable wrapper does not swallow the real controls inside it', () => {
  const r = hear('<div onclick="track()"><h2>Offers</h2><a href="/o">See offers</a><input type="text"><button></button></div>');
  assert.deepEqual(says(r).slice(1), ['heading level 2, Offers', 'link, See offers', 'edit text', 'button']);
  assert.deepEqual(rules(r).filter((x) => !x.startsWith('page-')), ['field-no-label', 'button-no-name']);
  assert.equal(r.tabOrder.length, 3);
});

test('a link with a click handler and no address cannot be reached', () => {
  const r = hear('<a onclick="go()">Next page</a>');
  assert.equal(r.items[1].kind, 'fake');
  assert.deepEqual(r.tabOrder, []);
});

test('a closed details reads only its summary; an open one reads everything', () => {
  assert.deepEqual(says(hear('<details><summary>Fare rules</summary><p>Hidden text</p></details>')).slice(1), ['Fare rules, button']);
  assert.ok(says(hear('<details open><summary>Fare rules</summary><p>Shown text</p></details>')).includes('Shown text'));
});

test('a label attached to nothing is read as text, not dropped', () => {
  const r = hear('<label>Date of journey</label><input type="text">');
  assert.deepEqual(says(r).slice(1), ['Date of journey', 'edit text']);
  assert.deepEqual(rules(r), ['field-no-label']);
});

test('radio buttons that share a name are one stop for the Tab key', () => {
  const r = hear('<label><input type="radio" name="berth"> Lower</label><label><input type="radio" name="berth"> Upper</label><button>Go</button>');
  assert.equal(r.tabOrder.length, 2);
});

test('each announced element records where it is and its own markup', () => {
  const r = hear('<form id="book"><div class="row"><input type="text" placeholder="From"></div></form>');
  const field = r.items.find((i) => i.kind === 'field');
  assert.equal(field.sel, 'form#book > div.row > input');
  assert.equal(field.html, '<input type="text" placeholder="From">');
  assert.ok(toMarkdown(r).includes('where: `form#book > div.row > input`'));
});
