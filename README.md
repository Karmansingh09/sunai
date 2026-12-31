# Sunai (सुनाई)

**Hear it. Repair it. Write to them.** Live: https://karmansingh09.github.io/sunai/

A screen reader can only read what a page tells it. When a page says nothing, a blind visitor hears "button", "edit text", "image", and cannot book the ticket or pay the bill.

Sunai does three things about that:

1. **Hear.** It turns the screen black and plays a page the way a screen reader would, so people who build pages hear the problem for the first time.
2. **Repair.** One click repairs the page without waiting for its developer. Sunai reads the clues left in the code (a placeholder, the name of a click handler, where a link goes, the sentence before "click here") and writes them where a screen reader looks. Clickable things become reachable by keyboard, and text styled as headings becomes headings. As a bookmark, it does this on any live site, for the person's own screen reader.
3. **Write.** For what cannot be guessed, it writes the letter to the people who run the site, in English or Hindi, with the WCAG numbers for their developers.

![The Sunai board](docs/board.png)

## Try it in one minute

1. Open the [live site](https://karmansingh09.github.io/sunai/) in Chrome or Edge, with sound on.
2. Press **Lights off. Play the form.** The whole screen goes black and a typical train booking form is read to you.
3. Press **Lights on**. The verdict reads: *2 of 17 made sense.*
4. Press **Repair it now, without the developer.** The faults flip to fixed one by one: *2 → 14 of 17 make sense.* The three it could not guess are still listed, honestly.
5. Press **Lights off. Hear the repaired page.**

![Lights off](docs/dark.png)
![After the repair](docs/repaired.png)

## What it does

| Part | What you get |
| --- | --- |
| Lights off | A full-screen black dialog. Only sound, a pulsing stud and a count. Esc ends it. |
| The strip | One mark per thing read. A bar means it read fine. A stud means stop, something is wrong. The same code as tactile paving on a station platform. |
| Three ways to listen | Everything, only what the Tab key reaches (and what it never reaches), only headings. |
| Problems | About twenty checks, worst first. Each shows what was heard, where the element is (CSS path and opening tag), why it matters, the WCAG criterion and the fix. Copy or download as Markdown. |
| Repair | Names fields, buttons, links and pictures from clues in the code, makes clickable elements keyboard-reachable, promotes styled text to headings, sets a page title. Lists every change and where the guess came from. Never invents a name with no clue. |
| Repair a real site | The **Repair this page** bookmark runs the same repair on any open website, so the person's own screen reader reads the result. |
| Your own page | Paste HTML, choose a file, or use the **Hear this page** bookmark. Download the repaired HTML. |
| Write to a site | Tick what happened (ten common barriers). Sunai writes a letter with a plain account for the site owner and a checklist with WCAG numbers for their developers, in English or Hindi. Copy, share, email or download. |
| Reader language | The reader's own words in English, Hindi or Spanish (the last two are approximate). |
| Voice commands | "read this", "stop", "next", "headings", "पढ़ो", "रुको". Optional, behind a button. |

![Listening with the words and the page side by side](docs/listen.png)

## How it works

No server and no build step. `site/` is plain HTML, CSS and ES modules.

- `site/lib/engine.js` walks a parsed document in reading order. For each element it works out a role and an accessible name (aria-labelledby, aria-label, label, alt, text, title, placeholder, in that order), the Tab order, and which of about twenty rules it breaks. It is a pure function, so the same code runs in the browser and in Node tests.
- `site/lib/repair.js` is one self-contained function, so the same source runs in the tests, in the site and inside the bookmark on other people's pages.
- `site/lib/letter.js` turns ticked symptoms into a letter. Text in, text out.
- `site/lib/commands.js` maps spoken phrases in English, Hindi, Hinglish and Spanish to commands.
- `site/app.js` speaks with the browser's own `speechSynthesis`, plays short tones with WebAudio, and shows the page in a sandboxed frame with scripts removed.

### Privacy

Your HTML is not uploaded; there is no server to upload it to. Scripts in a pasted page are never run. The preview may load that page's images from their own servers. Voice commands use the browser's speech recognition, which in Chrome sends the short recording to Google, and only runs after you press the button.

## What Sunai cannot hear

- It is not a real screen reader. NVDA, JAWS, VoiceOver and TalkBack each word things differently.
- The repair guesses. A guess can be wrong, a control with no clue stays unnamed, the repair lasts until the page reloads, and sites with a strict content security policy block bookmarks like this one.
- It reads markup, not behaviour. Scripts are not run and style sheets are not applied, so content hidden by a style sheet is still read, and click handlers added from a script file are not seen.
- It cannot hear time-outs, focus traps, colour contrast or silent error messages. Those are in the letter form, because only a person can report them.
- A clean result is a start. Test with real assistive software and with disabled people.
- Simulators for testers already exist, such as the one in Silktide's browser extension. Sunai is a two-minute listening test for people who have never heard a screen reader, and a repair and a letter for people who have been shut out.

## Run it yourself

```sh
git clone https://github.com/Karmansingh09/sunai && cd sunai
npm install     # one dev dependency, used only by the tests
npm test        # 49 tests
npm run serve   # http://localhost:4174
```

Sample pages use invented names. Text is set in Atkinson Hyperlegible (Braille Institute), with Noto Sans Devanagari and IBM Plex Mono, all under the SIL Open Font License.

Built for hack-mas 2026. MIT licence.
