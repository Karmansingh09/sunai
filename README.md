# Sunai (सुनाई)

**A listening test for web pages.** Live: https://karmansingh09.github.io/sunai/

A blind visitor never sees your page. A screen reader reads it out, one piece at a time. Sunai turns the screen black and plays a page that way, then turns the lights on and shows which parts could not be understood by ear, with the line of HTML that fixes each one. If a page has shut you out, Sunai also writes the letter to the people who run it.

![The Sunai board](docs/board.png)

## Try it in one minute

1. Open the [live site](https://karmansingh09.github.io/sunai/) in Chrome or Edge, with sound on.
2. Press **Lights off. Play the form.** The whole screen goes black and a typical train booking form is read to you.
3. Press **Lights on**. The verdict reads: *2 of 17 made sense.*
4. Press **Now hear the same form, repaired.** Same layout, only the markup changed: *18 of 18.*

![Lights off](docs/dark.png)

## What it does

| Part | What you get |
| --- | --- |
| Lights off | A full-screen black dialog. Only sound, a pulsing stud and a count. Esc ends it. |
| The strip | One mark per thing read. A bar means it read fine. A stud means stop, something is wrong. The same code as tactile paving on a station platform. |
| Three ways to listen | Everything, only what the Tab key reaches (and what it never reaches), only headings. |
| Problems | About twenty checks, worst first. Each shows what was heard, where the element is (CSS path and opening tag), why it matters, the WCAG criterion and the fix. Copy or download as Markdown. |
| Your own page | Paste HTML, choose a file, or drag the **Hear this page** bookmark and click it on any site. |
| Write to a site | Tick what happened (ten common barriers). Sunai writes a letter with a plain account for the site owner and a checklist with WCAG numbers for their developers, in English or Hindi. Copy, share, email or download. |
| Reader language | The reader's own words in English, Hindi or Spanish (the last two are approximate). |
| Voice commands | "read this", "stop", "next", "headings", "पढ़ो", "रुको". Optional, behind a button. |

![Listening with the words and the page side by side](docs/listen.png)
![The problems ledger](docs/problems.png)
![The letter](docs/letter.png)

## How it works

No server and no build step. `site/` is plain HTML, CSS and ES modules.

- `site/lib/engine.js` walks a parsed document in reading order. For each element it works out a role and an accessible name (aria-labelledby, aria-label, label, alt, text, title, placeholder, in that order), the Tab order, and which of about twenty rules it breaks. It is a pure function, so the same code runs in the browser and in Node tests.
- `site/lib/letter.js` turns ticked symptoms into a letter. Text in, text out.
- `site/lib/commands.js` maps spoken phrases in English, Hindi, Hinglish and Spanish to commands.
- `site/app.js` speaks with the browser's own `speechSynthesis`, plays short tones with WebAudio, and shows the page in a sandboxed frame with scripts removed.

### Privacy

Your HTML is not uploaded; there is no server to upload it to. Scripts in a pasted page are never run. The preview may load that page's images from their own servers. Voice commands use the browser's speech recognition, which in Chrome sends the short recording to Google, and only runs after you press the button.

## What Sunai cannot hear

- It is not a real screen reader. NVDA, JAWS, VoiceOver and TalkBack each word things differently.
- It reads markup, not behaviour. Scripts are not run and style sheets are not applied, so content hidden by a style sheet is still read, and click handlers added from a script file are not seen.
- It cannot hear time-outs, focus traps, colour contrast or silent error messages. Those are in the letter form, because only a person can report them.
- A clean result is a start. Test with real assistive software and with disabled people.
- Simulators for testers already exist, such as the one in Silktide's browser extension. Sunai is a two-minute listening test for people who have never heard a screen reader, and a letter for people who have been shut out.

## Run it yourself

```sh
git clone https://github.com/Karmansingh09/sunai && cd sunai
npm install     # one dev dependency, used only by the tests
npm test        # 36 tests
npm run serve   # http://localhost:4174
```

Sample pages use invented names. Text is set in Atkinson Hyperlegible (Braille Institute), with Noto Sans Devanagari and IBM Plex Mono, all under the SIL Open Font License.

Built for hack-mas 2026. MIT licence.
