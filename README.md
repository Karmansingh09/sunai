# Sunai (सुनाई)

**Hear a web page the way a screen reader user does, then see what made no sense.**

Live: **https://karmansingh09.github.io/sunai/**

A blind visitor does not see a page. Software reads it to them, one piece at a
time. Sunai plays that reading back to you:

> "untitled document. image, IMG_0042.png. link, account. edit text. unlabelled.
> edit text. button. image, captcha.php. link, click here."

That is a train booking form. It looks fine on screen. Sunai then lists every
link, button, field and picture that could not be understood by ear, why it
hurts, and the line of HTML that fixes it.

![Sunai](docs/hero.png)

![The player, with the page preview on the right](docs/player.png)

## What it does

- **Reads the page aloud** with the browser's built-in voice, with a short
  tone before each item: a soft tick when it reads fine, a falling tone when it
  does not.
- **Screen off by default.** You listen first, the way a blind visitor has to,
  and turn the screen on afterwards. The part being read is outlined in the
  preview.
- **Tab key mode** plays only what a keyboard can reach, and shows, struck
  through, the controls it never reaches.
- **Headings mode** plays the outline people skim a page by. If there are no
  headings, it says so.
- **A verdict in plain numbers:** "2 of 17 links, buttons, fields and pictures
  make sense when heard".
- **Problems, worst first,** each with the words that were heard, the reason,
  the WCAG rule and a fix. Export as Markdown for an issue tracker.
- **Reader languages:** English, Hindi and Spanish. The reader's own words
  ("बटन", "लिंक", "शीर्षक स्तर 1") and its voice change; the page's text is read
  as written.
- **Usable without sight or a mouse.** Every action has one key (Space, arrows,
  E/T/H, S, +/−, 1–3, L, ?), the verdict and the help are spoken, and people
  who already run a screen reader can switch Sunai's voice off and have each
  line sent to their own reader instead.
- **Voice commands.** Press V and say "read this", "stop", "next", "headings",
  "open the sale page", "summary", or the same in Hindi ("पढ़ो", "रुको", "अगला").
- **Three ways to give it a page:** built-in samples (a broken form, the same
  form repaired, a shop page), pasted HTML or an .html file, and a bookmark
  button that sends whatever page you are on to Sunai in a new tab.

Everything runs in the browser. Nothing you paste is uploaded. There is no
server, no account and no paid service.

![Problems with the fix for each](docs/problems.png)

## Try it in one minute

1. Open the live link and press **Hear a real booking form**.
2. Listen with the screen off. Try to work out what the form wants.
3. Press **Turn the screen on**, then switch to **Tab key**.
4. Scroll to the verdict and press **Now hear the same form, repaired**. The
   two forms look the same on screen.

Sound needs a browser with a speech voice (Chrome or Edge on Windows, macOS,
Android; Safari on Apple devices). Without one, Sunai still plays the tones and
shows the reading as moving text.

## How it works

`site/lib/engine.js` walks a parsed document in order and works out, for each
part, a role and a name, following the same sources assistive software uses
(`aria-labelledby`, `aria-label`, `<label>`, `alt`, text content, `title`,
placeholder). It produces three things:

1. the list of spoken items,
2. the order the Tab key visits them,
3. the problems, from a table of about twenty rules.

It has no dependencies and only needs a `Document`, so the same file runs in
the browser and in the tests.

| Problem | Heard as | Rule |
|---|---|---|
| Button with only an icon | "button" | WCAG 4.1.2 |
| Field with no label | "edit text" | WCAG 3.3.2 |
| Picture with no description | "image, IMG_0042.png" | WCAG 1.1.1 |
| Link around a picture with no description | "link, account" | WCAG 2.4.4 |
| `<div onclick>` used as a button | plain text; Tab skips it | WCAG 2.1.1 |
| "Click here" | "link, click here" | WCAG 2.4.4 |

The full list is the `RULES` table at the top of the engine.

## Run it locally

```sh
git clone https://github.com/Karmansingh09/sunai
cd sunai
npm install        # one small test dependency
npm test           # 23 tests
npm run serve      # http://localhost:4174
```

One of the tests runs Sunai on its own page and fails if it finds a blocker or
serious problem there.

## Limits

- **It is not a real screen reader.** NVDA, JAWS, VoiceOver and TalkBack each
  phrase things differently. Sunai follows the same naming rules, but its
  wording matches none of them exactly.
- **It reads markup, not behaviour.** Scripts are never run and style sheets
  are not applied. Clickable elements are found by their `onclick` attribute;
  handlers attached from a script file are not seen. The bookmark button helps
  with pages built by script, because it sends the page as it is after loading.
- **It cannot fetch a web address,** because browsers stop one site reading
  another.
- **Voice commands rely on the browser.** Reading aloud is done on the device.
  Recognising a spoken command is done by the browser's speech service, which
  in Chrome sends that short recording to Google. It listens only after you
  press the button. Commands control the reading; Sunai never fills in or
  submits the page it reads.
- **A clean result is a start.** Colour contrast, focus visibility, error
  messages and timing are outside what it hears. Test with real assistive
  software and with disabled users.

## Built for

hack-mas 2026 (Devfolio), 30–31 December 2026. The look borrows from things made to be found without sight: station tactile paving, braille cells, and high-contrast black and yellow. Sample pages use invented names.
Text is set in Atkinson Hyperlegible and IBM Plex Mono, both under the SIL Open Font License. Code
is MIT licensed.
