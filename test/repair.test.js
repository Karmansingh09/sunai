import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';
import { repair, tally, repairBookmark } from '../site/lib/repair.js';
import { listen } from '../site/lib/engine.js';
import { SAMPLES, withFileNames } from '../site/lib/samples.js';

const page = (body, head = '') => new DOMParser().parseFromString(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`, 'text/html');
const fix = (body) => { const doc = page(body); return { doc, changes: repair(doc) }; };

test('a placeholder becomes a lasting name', () => {
  const { doc, changes } = fix('<input type="text" placeholder="From">');
  assert.equal(doc.querySelector('input').getAttribute('aria-label'), 'From');
  assert.equal(changes[0].from, 'its placeholder');
});

test('text just before a field, its name in the code, or its type name it', () => {
  const { doc } = fix('<div><span>Mobile number:</span><input id="a"></div><input id="b" name="pname"><input id="c" type="email"><p><input type="checkbox" id="d"> Senior citizen</p>');
  const label = (id) => doc.getElementById(id).getAttribute('aria-label');
  assert.equal(label('a'), 'Mobile number');
  assert.equal(label('b'), 'Passenger name');
  assert.equal(label('c'), 'Email');
  assert.equal(label('d'), 'Senior citizen');
});

test('a heading above a field is not mistaken for its label; a table cell beside it is used', () => {
  const { doc } = fix('<div class="title">Pay bill</div><input id="a" name="consumer_no"><table><tr><td>Bill amount</td><td><input id="b"></td></tr></table>');
  assert.equal(doc.getElementById('a').getAttribute('aria-label'), 'Consumer number');
  assert.equal(doc.getElementById('b').getAttribute('aria-label'), 'Bill amount');
});

test('a field with no clue at all is left alone', () => {
  const { doc, changes } = fix('<div><input type="text"></div>');
  assert.equal(doc.querySelector('input').getAttribute('aria-label'), null);
  assert.equal(changes.length, 0);
});

test('a field that already has a label is not touched', () => {
  const { changes } = fix('<label for="x">City</label><input id="x" placeholder="e.g. Pune">');
  assert.equal(changes.length, 0);
});

test('a clickable div becomes a button the keyboard can reach', () => {
  const { doc, changes } = fix('<div class="go" onclick="search()">Search trains</div>');
  const el = doc.querySelector('.go');
  assert.equal(el.getAttribute('role'), 'button');
  assert.equal(el.getAttribute('tabindex'), '0');
  assert.equal(changes[0].type, 'reach');
});

test('an icon-only control is named from its click handler, its icon class or where it goes', () => {
  const { doc } = fix('<div id="a" onclick="swapStations()"><svg></svg></div><button id="b"><i class="fa fa-search"></i></button><a id="c" href="/my/account"><img src="/i/usr.png"></a><button id="d" class="ic"><svg></svg></button>');
  const label = (id) => doc.getElementById(id).getAttribute('aria-label');
  assert.equal(label('a'), 'Swap stations');
  assert.equal(label('b'), 'Search');
  assert.equal(label('c'), 'Account');
  assert.equal(label('d'), null, 'no clue, no guess');
  assert.equal(doc.querySelector('#c img').getAttribute('alt'), '');
});

test('"click here" gets the sentence it belongs to', () => {
  const { doc } = fix('<p>Cancellation charges apply. <a href="/refunds">Click here</a>. For senior citizen concession <a href="/c">click here</a>.</p>');
  const [a, b] = doc.querySelectorAll('a');
  assert.equal(a.getAttribute('aria-label'), 'Click here: Cancellation charges apply');
  assert.equal(b.getAttribute('aria-label'), 'click here: For senior citizen concession');
});

test('a picture is named only when its file name says something', () => {
  const { doc } = fix('<img id="a" src="/img/IMG_0042.png"><img id="b" src="/img/delivery-truck.jpg"><img id="c" src="/captcha.php">');
  assert.equal(doc.getElementById('a').getAttribute('alt'), null);
  assert.equal(doc.getElementById('b').getAttribute('alt'), 'Delivery truck');
  assert.match(doc.getElementById('c').getAttribute('alt'), /Picture code/);
});

test('text styled as a heading becomes one, and the page gets a title; real headings are respected', () => {
  const { doc } = fix('<div class="big">Book a ticket</div><div class="sub">Journey</div><div class="note">Seats are filling fast.</div>');
  assert.equal(doc.querySelector('.big').getAttribute('aria-level'), '1');
  assert.equal(doc.querySelector('.sub').getAttribute('aria-level'), '2');
  assert.equal(doc.querySelector('.note').getAttribute('role'), null);
  assert.equal(doc.querySelector('title').textContent, 'Book a ticket');
  const kept = fix('<h1>Real</h1><div class="title">Not promoted</div>');
  assert.equal(kept.doc.querySelector('.title').getAttribute('role'), null);
});

test('the broken booking form: most controls make sense after repair, and nothing is invented', () => {
  const sample = SAMPLES.find((s) => s.id === 'rail-broken');
  const before = withFileNames(new DOMParser().parseFromString(sample.html, 'text/html'), listen);
  const doc = new DOMParser().parseFromString(sample.html, 'text/html');
  let changes;
  const after = withFileNames(doc, (d) => { changes = repair(d); return listen(d); });
  assert.equal(before.stats.clear, 2);
  assert.ok(after.stats.clear >= 12, `clear after repair: ${after.stats.clear} of ${after.stats.controls}`);
  assert.ok(after.stats.clear < after.stats.controls, 'some things cannot be guessed and stay broken');
  assert.equal(after.stats.unreachable, 0);
  assert.ok(after.stats.headings >= 3);
  const t = tally(changes);
  assert.equal(t.total, changes.length);
  assert.ok(t.names >= 8 && t.reach === 2 && t.headings === 3);
});

test('a repaired page is not repaired twice', () => {
  const { doc } = fix('<input placeholder="From"><div onclick="go()">Go</div>');
  assert.equal(repair(doc).length, 0);
});

test('the bookmark carries the whole repair and nothing from outside it', () => {
  const link = repairBookmark();
  assert.ok(link.startsWith('javascript:'));
  const code = decodeURIComponent(link.slice('javascript:'.length));
  assert.ok(code.includes('function repair(doc') && !code.includes('import '));
  assert.doesNotThrow(() => new Function(code));
});
