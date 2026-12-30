import test from 'node:test';
import assert from 'node:assert/strict';
import { SYMPTOMS, buildLetter, mailtoFor, siteOf } from '../site/lib/letter.js';

test('every symptom has its three sentences in both languages and a WCAG number', () => {
  assert.equal(SYMPTOMS.length, 10);
  for (const s of SYMPTOMS) {
    assert.match(s.wcag, /^\d\.\d\.\d/);
    for (const lang of ['en', 'hi']) for (const k of ['pick', 'said', 'check']) assert.ok(s[lang][k].length > 8, `${s.id} ${lang} ${k}`);
    assert.match(s.hi.said, /[\u0900-\u097F]/);
  }
});

test('the task comes before the page, and each ticked symptom gives a sentence, a check and its rule', () => {
  const { subject, body } = buildLetter({ url: 'https://www.example.org/book', task: 'Book a train ticket to Pune', reader: 'TalkBack', name: 'A. Kumar', symptoms: ['button-unnamed', 'captcha'] });
  assert.equal(subject, 'Accessibility problem on example.org');
  assert.ok(body.indexOf('Book a train ticket to Pune') < body.indexOf('https://www.example.org/book'));
  assert.ok(body.includes('I use TalkBack'));
  assert.ok(body.includes('1. A button is announced only as "button"'));
  assert.ok(body.includes('2. A security code is shown only as a picture'));
  assert.ok(body.includes('(WCAG 4.1.2)') && body.includes('(WCAG 1.1.1)'));
  assert.ok(!body.includes('timed out'));
  assert.ok(body.trimEnd().endsWith('A. Kumar'));
});

test('Hindi letter is in Devanagari and has no gaps', () => {
  const { subject, body } = buildLetter({ lang: 'hi', url: 'example.org', symptoms: SYMPTOMS.map((s) => s.id), india: true });
  assert.match(subject, /सुलभता/);
  assert.match(body, /नमस्ते/);
  assert.ok(!/undefined|null|\[object/.test(body));
  assert.ok(body.includes('यह कानूनी सलाह नहीं है'));
});

test('the legal paragraph appears only when asked, and says it is not legal advice', () => {
  assert.ok(!buildLetter({ symptoms: ['images'] }).body.includes('Rights of Persons with Disabilities'));
  const withLaw = buildLetter({ symptoms: ['images'], india: true }).body;
  assert.ok(withLaw.includes('Rights of Persons with Disabilities Act, 2016') && withLaw.includes('not legal advice'));
});

test('findings from a Sunai check are appended, at most eight', () => {
  const findings = Array.from({ length: 12 }, (_, k) => ({ title: 'Button with no name', say: 'button', sel: `div.row > button:nth-of-type(${k + 1})` }));
  const body = buildLetter({ findings }).body;
  assert.equal(body.split('heard as "button"').length - 1, 8);
  assert.ok(body.includes('where: div.row > button:nth-of-type(1)'));
});

test('an empty form still gives a sendable letter', () => {
  const { subject, body } = buildLetter();
  assert.equal(subject, 'Accessibility problem on your website');
  assert.ok(body.startsWith('Hello,') && body.includes('I use a screen reader'));
});

test('the email link stays under 2,000 characters even for the longest letter', () => {
  const letter = buildLetter({ lang: 'hi', url: 'https://example.org/a/very/long/path', task: 'x'.repeat(300), symptoms: SYMPTOMS.map((s) => s.id), india: true });
  const link = mailtoFor(letter);
  assert.ok(link.startsWith('mailto:?subject=') && link.length < 2000, String(link.length));
  assert.equal(siteOf('www.irctc.example/booking'), 'irctc.example');
});
