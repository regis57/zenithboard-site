# Changelog

All notable changes to zenithboard.app. The site has no version number of its own: every commit on `main` is a
release. Dates are the day the change went online.

## 2026-12-28 — Pull requests without a tool's signature

Nothing changes on the pages.

- `.github/workflows/pr-description.yml` and `tools/pr-footer.mjs`: the signature the tool that opens a pull request
  pastes under its description is taken off when the pull request is opened or edited, and from older ones on demand.
  The script always comes from `main`, reads the description as data and changes nothing but that text.

## 2026-12-25 — Three notes for the real wall

Nothing changes on the pages: `social/` is not built into the site.

- `social/calendar.json`: three more notes, twelve in all, for the three Shorts cut from the owner's screen
  recording of the wall of 25 December 2026 (the split-flap board, the dot matrix with its two flags, the settings
  changing on the wall): 26 December 2026, then 19 and 23 January 2027, at 18:15 in Paris, the owner's choice of
  the same day (*oui fait ce que tu proposes*). Each waits for its video, scheduled on YouTube at 18:00 the same
  day, to be public.
- `social/img/short-real-flap.jpg`, `short-real-dots.jpg`, `short-real-settings.jpg`: their card pictures, cut
  from the Shorts. The Planespotters photo the wall shows is in none of them, nor in the Shorts: its terms ask
  that it be shown only by the screen that fetches it.
- `docs/SOCIAL.md`: the robot's login was checked on the real Bluesky on 25 December 2026, once the owner had
  pasted the secret (*Login works*, nothing posted). No post has been sent yet: the note of 26 December is the
  first.

## 2026-12-25 — A robot for the notes on Bluesky

Nothing changes on the pages: `social/` is not built into the site.

- `social/calendar.json`: nine notes for @zenithboard.bsky.social, from 29 December 2026 to 16 January 2027, the
  owner's choice of the same day (*on y va*): six for the Shorts scheduled on YouTube on the same days (what the
  networks give back, a Pi 3B is enough, ADS-B in 20 seconds, one MLAT client, the parts list, MLAT in 20 seconds)
  and three that send to the site's pages (what the account is, where to put the antenna, what a receiver shares).
- `social/post.mjs`: the robot. It posts an entry from its time and for twenty hours, once: it reads the account's
  own posts first and never sends the same text twice; a Short's post waits until its video is public (YouTube's
  oEmbed address, read on the real service the same day for a public Short and for a scheduled one). Links and
  hashtags are marked up in UTF-8 bytes, the card's picture is uploaded with it. No dependency; https only; links
  to zenithboard.app, YouTube and GitHub only, or the calendar does not validate.
- `.github/workflows/social.yml` (*Social posts*): by the clock (Tuesdays, Thursdays, Saturdays, 17:20 UTC) or by
  hand, with a dry run (the default by hand), a login check and a `now` to look at another day. Never started by a
  push or a pull request; `main` of this repository only; read-only token; GitHub's own two actions pinned by SHA;
  form inputs passed as environment variables; one run at a time.
- The repository's first secret, `BLUESKY_APP_PASSWORD`, an app password made for this robot alone, pasted by the
  owner into GitHub's encrypted settings. Until it exists the robot posts nothing. `docs/OPERATIONS.md` says where
  it lives and how to rotate it.
- `social/post.test.mjs`, 14 tests against a stand-in for Bluesky and YouTube (`npm run social:test`, in `npm test`
  and in CI): the calendar itself, the byte positions, the twenty hours, posted once, found on a later page or on a
  server that lists oldest first, nothing posted when the account cannot be read, the wait for the video, the
  refusals, and no secret ever printed. **Not yet run against the real Bluesky**: the first run with the secret is
  the test.
- New page `docs/SOCIAL.md`; README, `docs/ARCHITECTURE.md` and `docs/OPERATIONS.md` say the robot exists and
  where its secret is.

## 2026-12-25 — Six advisories on domutils closed

- `package.json`: an npm override pins `css-select` to 7.0.0, which takes `domutils` 4.1.2 in place of 3.2.2 and closes
  the six advisories published on domutils 4.0.2 and earlier (GHSA-42h4-gpjh-8xhf, GHSA-qx47-vpjg-465w,
  GHSA-f3vc-4w2g-4762, GHSA-5pwf-qwq7-cwxj, GHSA-pvqx-4ghw-x6gp, GHSA-67qx-9g9r-35qr: deeply nested documents that
  overflow the stack or take quadratic time). It came in through Astro → svgo 4.1.0 → css-select ^6 → domutils ^3, and
  no svgo release takes css-select 7 yet; Dependabot's own attempt of 24 December failed. `npm audit
  --audit-level=high`, red on every run since the advisories, passes again (one moderate note on semver remains).
  Build-time only: the built site is byte for byte the same with and without the override (the same hash over
  `dist/`), and svgo's selector plug-ins were run against css-select 7. Remove the override once svgo depends on
  css-select 7 or later.

## 2026-12-14 — Three Dependabot alerts on css-what closed

- `package.json`: an npm override pins `css-what` to 8.1.0, which fixes GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff and
  the CSS injection alert (selectors that overflow the parser or the serialiser, raw delimiters re-emitted). It came in
  through Astro → svgo 4.1.0 → css-what ^7, and no svgo release takes css-what 8 yet. 8.0 only made the package
  ESM-only, which Node 22.23 and later load. Build-time only: nothing changes on the pages. Remove the override once
  svgo depends on css-what 8.1 or later.

## 2026-11-17 — The visit counter may report

- `public/_headers`: `connect-src` also allows `'self'`. Inserted by Cloudflare, the beacon sends its page views to the
  site's own `/cdn-cgi/rum`, which the policy refused: the counter loaded but could not count. Nothing else changes.

## 2026-11-17 — An anonymous visit counter (Cloudflare Web Analytics)

- The site now counts its visitors with Cloudflare Web Analytics, the owner's decision: the network figures Cloudflare
  shows for a zone are mostly scanners and bots, and this counter is the only way to see real people. The beacon sets no
  cookie and keeps no personal data, and it is the site's one third party.
- `public/_headers`: the Content-Security-Policy lets `https://static.cloudflareinsights.com` in `script-src` and
  `https://cloudflareinsights.com` in `connect-src`, and nothing else; both were `'self'` and `'none'` before.
- Cloudflare inserts the beacon itself at the edge (Web Analytics, automatic setup): the repository holds no script
  and no site token, `dist/` is unchanged, and `tools/csp-check.mjs` and the tests still forbid any third party in the
  build.
- The sentence "no cookie, no tracker, no third-party request" is rewritten in the footer, *About* and *FAQ* of all
  twenty-two languages: no cookie, and the only third party is Cloudflare's anonymous visit counter. README and
  `docs/ARCHITECTURE.md` say the same.

## 2026-11-16 — Security policy, code scanning, a stricter CSP check

- `SECURITY.md`: security problems are reported privately through GitHub's private vulnerability reporting, never in a
  public issue. CodeQL code scanning (default setup) now runs on every push and pull request.
- `tools/csp-check.mjs`, after CodeQL's three findings: a page's own origin is told from another by parsing the URL,
  not by its prefix (`https://zenithboard.app.example.com` no longer passes for the site), and an inline script whose
  closing tag carries spaces or a line break (`</script >`) is still caught. The built site is unchanged.
- Dependencies: Astro 7.4.7 (a moderate security alert), html-validate 11.18.0, `@types/node` 26.6.6.

## 2026-11-15 — Version 1.2 is out

- The *ZenithBoard* page's notice announces ZenithBoard 1.2.0, published on 15 November 2026: three optional things, the
  emergency squawk banner on the wall (which aircraft and where), the choice of the network that does MLAT, and a
  message in the Telegram chat when the receiver goes deaf or weak. It says 1.0 and 1.1 came out the day before. All
  twenty-two languages.

## 2026-11-14 — Version 1.1 is out

- The *ZenithBoard* page's notice announces ZenithBoard 1.1.0, published on 14 November 2026: the aircraft's heading in
  the posts and the messages, and three things that stay off until turned on (airline names for flights without a
  route, aircraft never to post, the closest distance in the Telegram messages). It still says 1.0 came out the same
  day after the release candidate. All twenty-two languages.

## 2026-11-14 — Version 1.0 is out

- The *ZenithBoard* page's notice no longer announces a release candidate and 29 November: ZenithBoard 1.0.0 was
  published on 14 November 2026. It says so, that the candidate ran on the author's Pi from 25 October with fixes only,
  and that new features come again with 1.1. All twenty-two languages.

## 2026-11-11 — About: the site's repository sentence removed

- The *About* page's *Write to the author* no longer ends with "The repository of this site is separate; its README
  explains how a page is edited and published": it served only someone editing the site, not a visitor. Bugs, ideas
  and translations still go to the ZenithBoard repository; the footer's source link stays. All twenty-two languages.

## 2026-11-02 — ZenithBoard's YouTube channel

- The footer of every page links [ZenithBoard's YouTube channel](https://www.youtube.com/@ZenithBoard-ADSB) beside
  ZenithBoard on GitHub, and the *ZenithBoard* page's *The wall* ends with it after the demo: watch it first, in short
  videos. Both in all twenty-two languages. A link only: nothing is loaded from YouTube, the CSP is unchanged.

## 2026-11-01 — Commits with the owner's noreply address

- `CLAUDE.md`: a session commits with the owner's GitHub noreply address; GitHub now refuses pushes that expose the
  private e-mail. Nothing on the site changes.

## 2026-10-30 — Telegram messages

- The *ZenithBoard* page gains a *Telegram* section after *Bluesky*, in all twenty-two languages: ZenithBoard 0.99.6's
  messages to your own chat (the crossings of the sharing radius, the emergency squawks anywhere in range, never posted
  to Bluesky; the bot's token kept on the Pi). The words follow the console's own translations. Text only.

## 2026-10-30 — AirNav Radar's claim page, said as a registration

- *Join the community*, AirNav Radar's paragraph: the page where the station is linked to an account is now called
  its registration page in every language but English, at the owner's word (*enregistrement*). The words chosen for
  *claim* read as *demand* or *complaint* in several languages (Japanese クレーム, Spanish *reclamar*), or needed
  the English word in brackets (Japanese and Korean).

## 2026-10-30 — AirNav Radar, the fifth network

- ZenithBoard 0.99.6 feeds AirNav Radar too. In all twenty-two languages: *Join the community* says five networks,
  with a section for AirNav Radar (its feeder rbfeeder, formerly RadarBox; a Business account in return; the station
  linked to an account by pasting the Pi's sharing key on the claim page), five MLAT clients not four, and AirNav Radar
  among the free accounts to make; the home page names its Business account among what the networks give back; the
  *ZenithBoard* page says five networks and lists it among the feeders. Text only.

## 2026-10-30 — The release candidate's month starts again

- The notice at the top of the *ZenithBoard* page, in all twenty-two languages: on 30 October two features came in
  (ZenithBoard 0.99.6: AirNav Radar and Telegram messages), so the month starts again, and 1.0 follows on
  29 November 2026 at the earliest, no longer 25 November. Text only, in the existing callout.

## 2026-10-25 — ZenithBoard is a release candidate for 1.0

- A short notice at the top of the *ZenithBoard* page, in all twenty-two languages: since 25 October 2026 version
  0.99 is frozen, fixes only for a month while the author's Pi runs untouched, and 1.0 follows on 25 November 2026
  at the earliest if nothing is left open; a report on GitHub is welcome. A quoted block, the site's own callout
  style, no new code. Previewed in headless Chromium (French, Arabic right to left, English on a phone).

## 2026-10-25 — Hindi, the site's twenty-second language

- **Hindi (हिन्दी)**, with India's flag, placed after Swahili as in ZenithBoard 0.55.0's console: the seven pages and
  the interface, `reviewed: false` until a native speaker has read them. The console's own Hindi words are reused
  for the same things (वॉल, रिसीवर, कंसोल, the five colours).
- *About* and *ZenithBoard* said twenty-one languages: twenty-two now, in every language, with the *About* heading.
- `CLAUDE.md`: the owner's standing rules for a session, among them that every change goes into every language and
  that the site follows ZenithBoard's languages. The README says how a language is added.

## 2026-10-25 — A copy button on every code block

- Each code block (the commands on "Build a receiver" and wherever else one appears) has a copy button at its top
  right, as on GitHub: one click puts the commands on the clipboard and the icon becomes a tick for two seconds.
  Plain script from the site itself (`public/js/copy-code.js`), no inline code, no third party, so the
  Content-Security-Policy is unchanged. The colour follows the chosen theme.
- Two new interface strings, "Copy" and "Copied", translated into all 21 languages in the same commit
  (`copy`, `copied` in `src/i18n/ui/*.json`, carried to the script by `data-copy-label` and `data-copied-label` on `<html>`).
- New test `tests/copy.spec.ts`: in every language, on a computer and a phone, the button is on each block, labelled
  in the page's language, and really puts the block's text on the clipboard.

## 2026-10-23 — Pictures without words, the wall from the owner's own recording

- The MLAT picture: the arrival times are now 25 px bold with a black edge (they were 15 px and unreadable once
  the page scaled the picture down), and the aircraft is the wall's own glyph.
- What is ADS-B: four wordless pictures in the empty right-hand column, amber dots on black like the MLAT one
  (`tools/make-figures.mjs`): a satellite, an aircraft and its rings; what one message holds, once a second;
  antenna, radio stick, Pi, screen; the line of sight and the horizon. The MLAT picture is repeated under
  its own heading. Only their alt texts are words, translated in all 21 languages.
- Build a receiver: an icon for each of the five parts in the table (Pi, RTL-SDR stick, antenna, micro-SD
  card, power supply), drawn in dots, 64 px.
- The ZenithBoard page: new captures cut from a screen recording of the wall (0.54.0), the aircraft photos
  painted out (the photographers' pictures are not ours to republish): the dot-matrix wall and the split-flap
  roll as animated WebP, a sheet of six colours and looks, and the wall's settings panel, with one new sentence
  about it. The same two animations exist as GIF for posting elsewhere.
- `tools/i18n-check.mjs` now fails on a long line, or an image with its alt text, that is word for word the
  English one: an untranslated sentence cannot go through any more.
- The figures are drawn by `npm run logos`; they are plain SVG, no script, no text.

## 2026-10-22 — First release

- Seven pages (home, what is ADS-B, build a receiver, join the community, ZenithBoard, FAQ, about & support)
  in twenty-one languages, English at the root, the same list as ZenithBoard 0.53.1.
- The look of ZenithBoard's console: black, the wall's five colours (amber by default), dot-matrix logos,
  the same flags and language picker as the console.
- Static site on Cloudflare Workers (assets only, no Worker script), built by Workers Builds from `main`.
- Strict headers (`default-src 'none'`, HSTS preload, COOP/COEP/CORP, Permissions-Policy), no inline code,
  no third-party request, no cookie, no analytics.
- Later the same day: MLAT explained in the FAQ with a wordless picture (`tools/make-mlat.mjs`); the real
  captures of the wall on the ZenithBoard page; the sitemap built from the content; a lighter footer.
- Fixed before the end of the day, found by CI: the wordmark drawn grey instead of the wall's colour, fine
  print below WCAG AA contrast, Arabic pages scrolling sideways because of the skip link's offset.
- CI: npm audit, gitleaks, build, astro check, html-validate, csp-check, placeholders-check, i18n-check,
  lychee, Playwright on every page in every language, computer and phone, with axe.
