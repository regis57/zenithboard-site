// SPDX-License-Identifier: GPL-3.0-or-later
// The robot that posts the site's own notes to Bluesky (@zenithboard.bsky.social): the entries of
// social/calendar.json, each at its time, once. Run by .github/workflows/social.yml; docs/SOCIAL.md says how.
//
//   node social/post.mjs                 post what is due now
//   node social/post.mjs --dry-run       say what would be posted, post nothing, ask Bluesky nothing
//   node social/post.mjs --check-login   sign in, say who, post nothing
//   node social/post.mjs --list          the calendar against the clock, no network at all
//   node social/post.mjs --now=2026-12-29T18:16:00+01:00   pretend it is that time
//
// The same switches as environment variables, which is how the workflow passes them (nothing typed into a form
// ever reaches a shell): DRY_RUN, CHECK_LOGIN, NOW. The account's app password comes from BLUESKY_APP_PASSWORD
// and from nowhere else; it is never printed, and no answer of Bluesky's that could carry a token is printed.
//
// No dependency on purpose: Node's own fetch, and a hundred lines anyone can read before trusting them with a
// password.

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CALENDAR = "social/calendar.json";
// An entry is posted from its time until twenty hours later: late enough for a GitHub schedule that starts
// hours after its minute, early enough that a forgotten entry never comes out a week old.
export const WINDOW_MS = 20 * 3600 * 1000;
export const MAX_GRAPHEMES = 300;                      // Bluesky's limit for a post
// Where a post may send its readers. A calendar that links anywhere else does not validate: a typo or a pasted
// address cannot make the account publish a stranger's link.
export const LINK_HOSTS = new Set(["zenithboard.app", "youtube.com", "www.youtube.com", "youtu.be", "github.com"]);
const THUMB_DIRS = ["social/img/", "public/img/"];
const THUMB_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
const THUMB_MAX = 950_000;                             // Bluesky refuses a blob over 1 MB
const TIMEOUT_MS = 20_000;
const COLLECTION = "app.bsky.feed.post";

export function graphemes(s) { return [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(s)].length; }
const bytes = (s) => Buffer.byteLength(s, "utf8");

// Links and hashtags of a post, as Bluesky wants them: positions counted in UTF-8 bytes, not in characters
// (the euro sign of the parts list is three bytes and one character).
export function findLinks(text) {
  const out = [];
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
    const uri = m[0].replace(/[.,;:!?)\]]+$/, "");       // the full stop that ends the sentence is not the link's
    out.push({ start: m.index, end: m.index + uri.length, uri });
  }
  return out;
}
export function facets(text) {
  const out = [];
  for (const l of findLinks(text)) out.push({ index: { byteStart: bytes(text.slice(0, l.start)), byteEnd: bytes(text.slice(0, l.end)) },
    features: [{ $type: "app.bsky.richtext.facet#link", uri: l.uri }] });
  for (const m of text.matchAll(/(^|\s)#([\p{L}\p{N}_]*[\p{L}_][\p{L}\p{N}_]*)/gu)) {
    const start = m.index + m[1].length, end = start + 1 + m[2].length;
    out.push({ index: { byteStart: bytes(text.slice(0, start)), byteEnd: bytes(text.slice(0, end)) },
      features: [{ $type: "app.bsky.richtext.facet#tag", tag: m[2] }] });
  }
  return out.sort((a, b) => a.index.byteStart - b.index.byteStart);
}

function httpsOn(uri, hosts) {
  let u; try { u = new URL(uri); } catch { return false; }
  return u.protocol === "https:" && !u.username && !u.password && (!hosts || hosts.has(u.hostname));
}
function thumbPath(root, rel) {
  if (typeof rel !== "string" || !THUMB_DIRS.some((d) => rel.startsWith(d)) || rel.includes("..") || rel.includes("\\")) return null;
  const abs = path.resolve(root, rel);
  return abs.startsWith(path.resolve(root) + path.sep) && THUMB_TYPES[path.extname(abs).toLowerCase()] ? abs : null;
}

// Everything that can be wrong with the calendar, in plain sentences. Empty when it is right.
export async function validate(calendar, root = ROOT) {
  const errors = [], seen = new Set();
  if (!Array.isArray(calendar)) return ["The calendar is not a list."];
  let last = -Infinity;
  for (const [i, e] of calendar.entries()) {
    const who = e && typeof e.id === "string" ? e.id : `entry ${i + 1}`;
    if (!e || typeof e !== "object") { errors.push(`${who}: not an object.`); continue; }
    if (typeof e.id !== "string" || !/^[a-z0-9][a-z0-9-]{1,60}$/.test(e.id)) errors.push(`${who}: its id must be lower-case letters, digits and dashes.`);
    else if (seen.has(e.id)) errors.push(`${who}: the id is used twice.`);
    seen.add(e.id);
    const at = typeof e.at === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/.test(e.at) ? Date.parse(e.at) : NaN;
    if (Number.isNaN(at)) errors.push(`${who}: "at" must be a time with its offset, such as 2026-12-29T18:15:00+01:00.`);
    else { if (at < last) errors.push(`${who}: comes before the entry above it; keep the calendar in the order of the clock.`); last = at; }
    if (typeof e.text !== "string" || !e.text.trim()) errors.push(`${who}: no text.`);
    else {
      const n = graphemes(e.text);
      if (n > MAX_GRAPHEMES) errors.push(`${who}: ${n} characters, Bluesky takes ${MAX_GRAPHEMES}.`);
      for (const l of findLinks(e.text)) if (!httpsOn(l.uri, LINK_HOSTS)) errors.push(`${who}: the link ${l.uri} is not https on one of ${[...LINK_HOSTS].join(", ")}.`);
    }
    if (e.wait_for !== undefined && !httpsOn(e.wait_for, new Set(["youtube.com", "www.youtube.com", "youtu.be"]))) errors.push(`${who}: "wait_for" must be the https address of a YouTube video.`);
    if (e.card !== undefined) {
      const c = e.card;
      if (!c || typeof c !== "object") errors.push(`${who}: "card" is not an object.`);
      else {
        if (!httpsOn(c.uri, LINK_HOSTS)) errors.push(`${who}: the card's address is not https on one of ${[...LINK_HOSTS].join(", ")}.`);
        if (typeof c.title !== "string" || !c.title.trim() || c.title.length > 300) errors.push(`${who}: the card needs a title (300 characters at most).`);
        if (typeof c.description !== "string" || c.description.length > 1000) errors.push(`${who}: the card needs a description (1,000 characters at most).`);
        if (c.thumb !== undefined) {
          const abs = thumbPath(root, c.thumb);
          if (!abs) errors.push(`${who}: the card's picture must be a .jpg or .png under ${THUMB_DIRS.join(" or ")}.`);
          else { const s = await stat(abs).catch(() => null);
            if (!s || !s.isFile()) errors.push(`${who}: the card's picture ${c.thumb} is not in the repository.`);
            else if (s.size > THUMB_MAX) errors.push(`${who}: the card's picture ${c.thumb} is ${s.size} bytes, ${THUMB_MAX} at most.`); }
        }
      }
    }
  }
  return errors;
}

export const due = (calendar, now) => calendar.filter((e) => { const at = Date.parse(e.at); return at <= now && now < at + WINDOW_MS; });
export const upcoming = (calendar, now) => calendar.find((e) => Date.parse(e.at) > now);
const firstLine = (t) => t.split("\n")[0].slice(0, 90);

export function buildRecord(entry, now, thumbBlob) {
  const record = { $type: COLLECTION, text: entry.text, createdAt: new Date(now).toISOString(), langs: ["en"] };
  const f = facets(entry.text); if (f.length) record.facets = f;
  if (entry.card) {
    const external = { uri: entry.card.uri, title: entry.card.title, description: entry.card.description };
    if (thumbBlob) external.thumb = thumbBlob;
    record.embed = { $type: "app.bsky.embed.external", external };
  }
  return record;
}

// One request. What comes back is a status and, when there is one, the JSON; a failure never carries the
// request's headers or body into a message.
async function call(fetchFn, url, init = {}) {
  let res;
  try { res = await fetchFn(url, { redirect: "error", ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }); }
  catch (err) { return { status: 0, json: null, why: err && err.name === "TimeoutError" ? "no answer in 20 seconds" : "the request did not go through" }; }
  let json = null; try { json = await res.json(); } catch { /* not JSON: the status says enough */ }
  return { status: res.status, json, why: json && typeof json.error === "string" ? json.error : "" };
}
const said = (r) => `HTTP ${r.status}${r.why ? " " + r.why : ""}`;

async function login(fetchFn, service, handle, password) {
  const r = await call(fetchFn, `${service}/xrpc/com.atproto.server.createSession`, { method: "POST",
    headers: { "content-type": "application/json" }, body: JSON.stringify({ identifier: handle, password }) });
  if (r.status !== 200 || !r.json || !r.json.accessJwt || !r.json.did) return { error: said(r) };
  // The account's own server, read from its identity document; the entryway (bsky.social) when it names none.
  const svc = ((r.json.didDoc && r.json.didDoc.service) || []).find((s) => s && (s.id === "#atproto_pds" || s.type === "AtprotoPersonalDataServer"));
  const pds = svc && httpsOn(svc.serviceEndpoint) ? String(svc.serviceEndpoint).replace(/\/+$/, "") : service;
  return { token: r.json.accessJwt, did: r.json.did, handle: r.json.handle || handle, pds };
}

// Is this exact text already on the account? Read from the account's own repository, newest first, back to
// two hours before the entry's time: the aircraft the Pi posts in between are simply read past.
export async function alreadyPosted(fetchFn, pds, did, entry) {
  const since = Date.parse(entry.at) - 2 * 3600 * 1000;
  let cursor = "", reverse = false;
  for (let page = 0; page < 15; page++) {
    const q = new URLSearchParams({ repo: did, collection: COLLECTION, limit: "100" });
    if (cursor) q.set("cursor", cursor); if (reverse) q.set("reverse", "true");
    const r = await call(fetchFn, `${pds}/xrpc/com.atproto.repo.listRecords?${q}`);
    if (r.status !== 200 || !r.json || !Array.isArray(r.json.records)) return { error: said(r) };
    const recs = r.json.records, when = (x) => Date.parse((x.value && x.value.createdAt) || "") || 0;
    if (recs.some((x) => x.value && x.value.text === entry.text)) return { posted: true };
    if (!recs.length || !r.json.cursor) return { posted: false };
    const newestFirst = recs.length < 2 || when(recs[0]) >= when(recs[recs.length - 1]);
    if (page === 0 && !reverse && !newestFirst) { reverse = true; cursor = ""; page = -1; continue; }   // oldest first: ask the other way round
    // Only a page that runs newest first says, once it is all older than the entry, that nothing later remains.
    if (newestFirst && recs.every((x) => when(x) && when(x) < since)) return { posted: false };
    cursor = r.json.cursor;
  }
  return { error: "more than 1,500 posts since the entry's time: not read to the end" };
}

// A scheduled YouTube video is private until its hour: its post waits for it. true, false, or null (not known).
// Asked of YouTube's oEmbed address, which answers 200 with the title for a public video and a refusal for a
// private one, the /shorts/ form included (read on the real service on 25 December 2026, for a public Short
// and for a scheduled one).
export async function videoIsPublic(fetchFn, url) {
  const r = await call(fetchFn, `https://www.youtube.com/oembed?${new URLSearchParams({ url, format: "json" })}`, { redirect: "follow" });
  if (r.status === 200) return !!(r.json && r.json.title);
  return [400, 401, 403, 404].includes(r.status) ? false : null;
}

async function uploadThumb(fetchFn, pds, token, root, rel) {
  const abs = thumbPath(root, rel); if (!abs) return { error: "the picture's path is refused" };
  const body = await readFile(abs);
  const r = await call(fetchFn, `${pds}/xrpc/com.atproto.repo.uploadBlob`, { method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": THUMB_TYPES[path.extname(abs).toLowerCase()] }, body });
  return r.status === 200 && r.json && r.json.blob ? { blob: r.json.blob } : { error: said(r) };
}

const truthy = (v) => ["1", "true", "yes", "on"].includes(String(v || "").toLowerCase());

export async function run({ argv = [], env = {}, fetchFn = globalThis.fetch, log = console.log, root = ROOT, clock = Date.now } = {}) {
  const has = (f) => argv.includes(f), arg = (n) => { const a = argv.find((x) => x.startsWith(n + "=")); return a ? a.slice(n.length + 1) : ""; };
  const dry = has("--dry-run") || truthy(env.DRY_RUN), check = has("--check-login") || truthy(env.CHECK_LOGIN), list = has("--list");
  const fail = (msg) => { log((env.GITHUB_ACTIONS ? "::error::" : "") + msg); return 1; };
  const nowText = arg("--now") || env.NOW || "", now = nowText ? Date.parse(nowText) : clock();
  if (Number.isNaN(now)) return fail(`"${nowText.slice(0, 40)}" is not a time. Write it like 2026-12-29T18:16:00+01:00.`);

  let calendar;
  try { calendar = JSON.parse(await readFile(path.resolve(root, CALENDAR), "utf8")); }
  catch { return fail(`${CALENDAR} cannot be read as JSON.`); }
  const errors = await validate(calendar, root);
  if (errors.length) { errors.forEach((e) => log(e)); return fail(`${CALENDAR}: ${errors.length} thing(s) to put right; nothing posted.`); }

  if (list) {
    for (const e of calendar) { const at = Date.parse(e.at);
      log(`${at > now ? "later  " : now < at + WINDOW_MS ? "DUE    " : "past   "} ${e.at}  ${e.id}  ${firstLine(e.text)}`); }
    return 0;
  }

  const service = (env.BLUESKY_SERVICE || "https://bsky.social").replace(/\/+$/, ""), handle = env.BLUESKY_HANDLE || "zenithboard.bsky.social";
  if (!httpsOn(service)) return fail("BLUESKY_SERVICE must be an https address.");
  const password = env.BLUESKY_APP_PASSWORD || "";

  if (check) {
    if (!password) return fail("BLUESKY_APP_PASSWORD is not set: the login cannot be checked.");
    const s = await login(fetchFn, service, handle, password);
    if (s.error) return fail(`Bluesky refused the login for ${handle} (${s.error}). Check the BLUESKY_APP_PASSWORD secret.`);
    log(`Login works: ${s.handle} (${s.did}). Nothing posted.`); return 0;
  }

  const todo = due(calendar, now);
  if (!todo.length) { const n = upcoming(calendar, now);
    log(n ? `Nothing due now. Next: ${n.id} at ${n.at}.` : "Nothing due now. The calendar has no later entry."); return 0; }

  if (dry) { for (const e of todo) log(`Would post ${e.id}: ${firstLine(e.text)}`); log("Dry run: nothing posted, Bluesky not asked."); return 0; }

  if (!password) return fail("BLUESKY_APP_PASSWORD is not set: nothing posted.");
  const s = await login(fetchFn, service, handle, password);
  if (s.error) return fail(`Bluesky refused the login for ${handle} (${s.error}). Check the BLUESKY_APP_PASSWORD secret. Nothing posted.`);

  let code = 0;
  for (const e of todo) {
    const before = await alreadyPosted(fetchFn, s.pds, s.did, e);
    if (before.error) { code = fail(`Skip ${e.id}: the account's posts could not be read (${before.error}); not posted, to be sure it is not posted twice.`); continue; }
    if (before.posted) { log(`Skip ${e.id}: already posted.`); continue; }
    if (e.wait_for) {
      const pub = await videoIsPublic(fetchFn, e.wait_for);
      if (pub === false) { log(`Skip ${e.id}: its video is not public yet (${e.wait_for}).`); continue; }
      if (pub === null) { log(`Skip ${e.id}: could not find out whether its video is public; it will be tried at the next run.`); continue; }
    }
    let blob;
    if (e.card && e.card.thumb) { const t = await uploadThumb(fetchFn, s.pds, s.token, root, e.card.thumb);
      if (t.error) log(`${e.id}: the card's picture was not taken (${t.error}); posting without it.`); else blob = t.blob; }
    const r = await call(fetchFn, `${s.pds}/xrpc/com.atproto.repo.createRecord`, { method: "POST",
      headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json" },
      body: JSON.stringify({ repo: s.did, collection: COLLECTION, record: buildRecord(e, clock(), blob) }) });
    if (r.status !== 200 || !r.json || !r.json.uri) { code = fail(`${e.id}: Bluesky did not take the post (${said(r)}).`); continue; }
    log(`Posted ${e.id}: ${r.json.uri}`);
  }
  return code;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await run({ argv: process.argv.slice(2), env: process.env });
}
