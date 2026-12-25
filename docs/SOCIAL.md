# The site's notes on Bluesky

[@zenithboard.bsky.social](https://bsky.app/profile/zenithboard.bsky.social) carries two kinds of post. The
aircraft crossing the sky of the reference Pi are posted by the Pi itself, with ZenithBoard's social sharing;
nothing here touches them. The **notes** (a new Short, where to put an antenna, what a receiver shares) are
posted by a small robot of this repository, from a calendar. This page is about the notes.

Nothing of it is part of the site: `social/` is not built, not served, and changes no page.

## The pieces

| File | What it is |
|---|---|
| `social/calendar.json` | The posts, in the order of the clock: when, the exact text, the card under it |
| `social/post.mjs` | The robot: reads the calendar, posts what is due, once. No dependency |
| `social/post.test.mjs` | Its tests, against a stand-in for Bluesky and YouTube. `npm run social:test`, also in CI |
| `social/img/` | The pictures of the cards (1200 × 630, cut from the Shorts) |
| `.github/workflows/social.yml` | Runs the robot: by the clock, or by hand from the Actions tab |

## Writing a post

Add an entry to `social/calendar.json`, in the order of the clock:

```json
{
  "id": "note-antenna",
  "at": "2027-01-07T18:15:00+01:00",
  "text": "Where to put an ADS-B antenna: ... https://zenithboard.app/build/\n\n#ADSB #RTLSDR",
  "card": { "uri": "https://zenithboard.app/build/", "title": "Build a receiver", "description": "...", "thumb": "public/img/og.png" }
}
```

- `id`: lower-case letters, digits and dashes, used once.
- `at`: the time with its offset (`+01:00` in winter, `+02:00` in summer in Paris).
- `text`: 300 characters at most, links and hashtags included; the robot marks them up itself.
- `card` (optional): the link card under the post. Its picture is a `.jpg` or `.png` under `social/img/` or
  `public/img/`, under 950 kB.
- `wait_for` (optional): the address of a YouTube video. The post goes out only once that video is public, so a
  Short scheduled for 18:00 and its post at 18:15 never come out in the wrong order.

Links may only point to zenithboard.app, YouTube or GitHub: a calendar that links elsewhere does not validate
and nothing is posted. `npm run social:list` shows the calendar against the clock, without any network;
`npm run social:test` checks it. A post already sent is never sent again, so its entry can stay in the file.

The rules of ZenithBoard's own posts hold here too: never the receiver's position, no airline or manufacturer
logo, a figure only when it was measured or can be read at its source.

## When it posts

An entry is posted from its time and for twenty hours after it. Before posting, the robot reads the account's
own posts back to two hours before the entry's time: the same text already there means *already posted*.

- **By the clock**: Tuesdays, Thursdays and Saturdays at 17:20 UTC. GitHub often starts a schedule hours late;
  the twenty hours absorb it.
- **On the minute**: a run started by hand (Actions → *Social posts* → *Run workflow*, **dry_run unticked**), or
  by anything allowed to start that workflow. The owner's scheduled Claude task does this at 18:15, Paris time.
- **To see without posting**: the same form with `dry_run` ticked (the default), and a time in `now` to look at
  another day. `check_login` signs in, says which account, and posts nothing.

What a run says, one line per entry: `Posted <id>: at://…`, `Skip <id>: already posted.`,
`Skip <id>: its video is not public yet (…)`, `Would post <id>: …` (dry run), `Nothing due now. Next: …`.

## The one secret

`BLUESKY_APP_PASSWORD`: an **app password** of the Bluesky account, made for this robot alone and named for it
(in Bluesky: Settings → Privacy and security → App passwords). Not the account's password, and not the app
password the Pi uses: either can be revoked without touching the other. An app password can post; it cannot
change the account's e-mail, password or handle.

It is pasted by the owner into the repository's settings (Settings → Secrets and variables → Actions → *New
repository secret*) and exists nowhere else: not in the repository, not in a log, not in a conversation. The
robot reads it from its environment, never prints it, and prints no answer of Bluesky's that could carry a
token.

Why a public repository can hold it safely:

- the workflow starts by the clock or by hand only. A pull request, from a fork or not, never runs it, so no
  code from outside ever runs next to the secret;
- it runs on `main` of this repository only, with a read-only token, one run at a time;
- the only actions used are GitHub's own checkout and setup-node, pinned to a full commit SHA;
- what is typed into the form (`now`) reaches the robot as an environment variable, never as part of a command;
- the robot talks https only, to Bluesky and, for `wait_for`, to YouTube's public oEmbed address.

## Stop it, or take a post back

- **Stop everything now**: Actions → *Social posts* → the ⋯ menu → *Disable workflow*. Or revoke the app password
  in Bluesky: every later run then fails its login and posts nothing.
- **Hold one post**: delete its entry (or move its `at` later) and commit before its time.
- **Take a post back**: delete it in Bluesky, and delete its entry within twenty hours of its time, or the next
  run posts it again.

## What has and has not been checked

The logic is covered by `social/post.test.mjs` against stand-ins: a green run proves the logic, never the real
services. Read on the real services on 25 December 2026: YouTube's oEmbed answers 200 with the title for a
public Short (the `/shorts/` address included) and refuses a scheduled one. The login was checked on the real
Bluesky the same evening, with the secret in place (`check_login` on `main`: *Login works*, nothing posted).
**No post has been sent yet**: the first note of the calendar, on 26 December 2026, is that test.
