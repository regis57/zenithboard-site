// SPDX-License-Identifier: GPL-3.0-or-later
// The robot against a stand-in for Bluesky and YouTube: nothing here reaches the network, and a green run
// proves the logic, never the real services. Run with: npm run social:test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { ROOT, CALENDAR, WINDOW_MS, validate, facets, findLinks, graphemes, due, upcoming, buildRecord, run } from "./post.mjs";

// Stand-ins put together at run time, so that no scanner takes a line of this file for a real secret.
const PASSWORD = ["not", "a", "real", "one"].join("-"), TOKEN = ["fake", "access", "jwt"].join("."), REFRESH = ["fake", "second", "jwt"].join(".");
const ENTRY = { id: "short-one", at: "2027-02-02T18:15:00+01:00", text: "A plane tracker for 60–120 €. https://youtube.com/shorts/AAAAAAAAAAA\n\n#ADSB #RaspberryPi",
  wait_for: "https://youtube.com/shorts/AAAAAAAAAAA",
  card: { uri: "https://youtube.com/shorts/AAAAAAAAAAA", title: "A title", description: "A description", thumb: "social/img/t.jpg" } };
const NOTE = { id: "note-two", at: "2027-02-04T18:15:00+01:00", text: "Where to put the antenna. https://zenithboard.app/build/" };
const AT = "--now=2027-02-02T18:16:00+01:00";

async function fixture(calendar = [ENTRY, NOTE]) {
  const root = await mkdtemp(path.join(os.tmpdir(), "zb-social-"));
  await mkdir(path.join(root, "social/img"), { recursive: true });
  await writeFile(path.join(root, CALENDAR), JSON.stringify(calendar));
  await writeFile(path.join(root, "social/img/t.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  return root;
}
// A Bluesky and a YouTube that answer what each test wants, and remember what they were asked.
function world({ login = 200, records = [[]], video = 200, list = 200, create = 200, ascendingFirst = false } = {}) {
  const calls = [];
  const json = (status, body) => ({ status, json: async () => body });
  const fetchFn = async (url, init = {}) => {
    const u = new URL(url); calls.push({ url, method: init.method || "GET", auth: init.headers && init.headers.authorization, body: init.body });
    if (u.pathname.endsWith("createSession")) return login === 200 ? json(200, { accessJwt: TOKEN, refreshJwt: REFRESH, did: "did:plc:test", handle: "zenithboard.bsky.social",
      didDoc: { service: [{ id: "#atproto_pds", type: "AtprotoPersonalDataServer", serviceEndpoint: "https://pds.example" }] } }) : json(login, { error: "AuthenticationRequired", message: "Invalid identifier or password" });
    if (u.pathname.endsWith("listRecords")) {
      if (list !== 200) return json(list, { error: "InternalServerError" });
      if (ascendingFirst && !u.searchParams.get("reverse")) return json(200, { records: [{ value: { text: "old", createdAt: "2020-01-01T00:00:00Z" } }, { value: { text: "less old", createdAt: "2020-01-02T00:00:00Z" } }], cursor: "c" });
      const page = Number(u.searchParams.get("cursor") || 0);
      return json(200, { records: records[page] || [], cursor: records[page + 1] ? String(page + 1) : undefined });
    }
    if (u.hostname === "www.youtube.com") return video === 200 ? json(200, { title: "A video" }) : json(video, null);
    if (u.pathname.endsWith("uploadBlob")) return json(200, { blob: { $type: "blob", ref: { $link: "bafkrei" }, mimeType: "image/jpeg", size: 4 } });
    if (u.pathname.endsWith("createRecord")) return create === 200 ? json(200, { uri: "at://did:plc:test/app.bsky.feed.post/3abc", cid: "bafy" }) : json(create, { error: "InvalidRequest" });
    return json(404, null);
  };
  return { calls, fetchFn };
}
async function go(argv, opts = {}, env = { BLUESKY_APP_PASSWORD: PASSWORD }) {
  const w = world(opts.world), lines = [], root = opts.root || await fixture(opts.calendar);
  const code = await run({ argv, env, fetchFn: w.fetchFn, log: (l) => lines.push(String(l)), root, clock: () => Date.parse("2027-02-02T18:16:00+01:00") });
  const out = lines.join("\n");
  assert.ok(!out.includes(PASSWORD) && !out.includes(TOKEN) && !out.includes(REFRESH), "a secret was printed");
  return { code, out, calls: w.calls, created: w.calls.filter((c) => c.url.endsWith("createRecord")) };
}

test("the calendar in the repository is valid", async () => {
  const calendar = JSON.parse(await readFile(path.join(ROOT, CALENDAR), "utf8"));
  assert.deepEqual(await validate(calendar), []);
  assert.ok(calendar.length > 0);
});

test("a wrong calendar is refused, each fault named", async () => {
  const root = await fixture();
  const bad = [
    { ...ENTRY, id: "Short One" }, { ...ENTRY }, { ...ENTRY, id: "dup" }, { ...ENTRY, id: "dup" },
    { ...ENTRY, id: "no-offset", at: "2027-02-02T18:15:00" }, { ...ENTRY, id: "long", text: "x".repeat(301) },
    { ...ENTRY, id: "stranger", text: "See https://example.com/page" }, { ...ENTRY, id: "http", text: "See http://zenithboard.app/" },
    { ...ENTRY, id: "escape", card: { ...ENTRY.card, thumb: "social/img/../../package.json" } },
    { ...ENTRY, id: "elsewhere", card: { ...ENTRY.card, thumb: "src/assets/logo-zb.svg" } },
    { ...ENTRY, id: "missing", card: { ...ENTRY.card, thumb: "social/img/none.jpg" } },
    { ...ENTRY, id: "wait", wait_for: "https://example.com/v" }, { ...ENTRY, id: "earlier", at: "2020-01-01T00:00:00Z" },
  ];
  const errors = (await validate(bad, root)).join("\n");
  for (const word of ["lower-case", "used twice", "with its offset", "301 characters", "example.com/page", "http://zenithboard.app/", "escape:", "elsewhere:", "none.jpg is not in the repository", "wait:", "earlier: comes before"]) assert.ok(errors.includes(word), word + " not reported in:\n" + errors);
  assert.deepEqual(await validate("nope", root), ["The calendar is not a list."]);
});

test("links and hashtags are placed in bytes, not characters", () => {
  const text = "60–120 €: https://zenithboard.app/build/. #ADSB #RaspberryPi, not #1 nor a#b", f = facets(text), buf = Buffer.from(text, "utf8");
  const cut = (x) => buf.subarray(x.index.byteStart, x.index.byteEnd).toString("utf8");
  assert.deepEqual(f.map(cut), ["https://zenithboard.app/build/", "#ADSB", "#RaspberryPi"]);
  assert.equal(f[0].features[0].uri, "https://zenithboard.app/build/");       // the sentence's full stop is not the link's
  assert.equal(f[1].features[0].tag, "ADSB");
  assert.equal(findLinks("(see https://zenithboard.app/join/)")[0].uri, "https://zenithboard.app/join/");
  assert.equal(graphemes("60–120 €"), 8);
});

test("an entry is due from its time and for twenty hours", () => {
  const at = Date.parse(ENTRY.at), cal = [ENTRY, NOTE];
  assert.deepEqual(due(cal, at - 1), []);
  assert.deepEqual(due(cal, at).map((e) => e.id), ["short-one"]);
  assert.deepEqual(due(cal, at + WINDOW_MS - 1).map((e) => e.id), ["short-one"]);
  assert.deepEqual(due(cal, at + WINDOW_MS), []);
  assert.equal(upcoming(cal, at).id, "note-two");
  assert.equal(upcoming(cal, Date.parse(NOTE.at)), undefined);
});

test("a due entry is posted once, with its links, its card and its picture", async () => {
  const r = await go([AT]);
  assert.equal(r.code, 0); assert.match(r.out, /Posted short-one: at:\/\/did:plc:test/);
  assert.equal(r.created.length, 1);
  const c = r.created[0], body = JSON.parse(c.body);
  assert.ok(c.url.startsWith("https://pds.example/"), "posted to the account's own server");
  assert.equal(c.auth, "Bearer " + TOKEN);
  assert.equal(body.repo, "did:plc:test"); assert.equal(body.collection, "app.bsky.feed.post");
  assert.equal(body.record.text, ENTRY.text); assert.deepEqual(body.record.langs, ["en"]);
  assert.equal(body.record.facets.length, 3);
  assert.equal(body.record.embed.external.uri, ENTRY.card.uri);
  assert.equal(body.record.embed.external.thumb.ref.$link, "bafkrei");
  assert.ok(r.calls.every((x) => x.url.startsWith("https://")), "https only");
});

test("an entry already on the account is not posted again", async () => {
  const r = await go([AT], { world: { records: [[{ value: { text: "an aircraft", createdAt: "2027-02-02T17:15:30Z" } }, { value: { text: ENTRY.text, createdAt: "2027-02-02T17:15:20Z" } }]] } });
  assert.equal(r.code, 0); assert.match(r.out, /Skip short-one: already posted/); assert.equal(r.created.length, 0);
});

test("the earlier post is found on a later page, and on a server that lists oldest first", async () => {
  const aircraft = (n, min) => Array.from({ length: n }, (_, i) => ({ value: { text: "aircraft " + i, createdAt: new Date(Date.parse("2027-02-02T17:15:59Z") - (min + i) * 1000).toISOString() } }));
  const second = await go([AT], { world: { records: [aircraft(100, 0), [...aircraft(50, 100), { value: { text: ENTRY.text, createdAt: "2027-02-02T17:15:10Z" } }]] } });
  assert.match(second.out, /already posted/); assert.equal(second.created.length, 0);
  const flipped = await go([AT], { world: { ascendingFirst: true, records: [[{ value: { text: ENTRY.text, createdAt: "2027-02-02T17:15:10Z" } }]] } });
  assert.match(flipped.out, /already posted/); assert.ok(flipped.calls.some((c) => c.url.includes("reverse=true")));
});

test("when the account's posts cannot be read, nothing is posted", async () => {
  const r = await go([AT], { world: { list: 500 } });
  assert.equal(r.code, 1); assert.equal(r.created.length, 0); assert.match(r.out, /could not be read/);
});

test("a Short's post waits for its video to be public", async () => {
  for (const status of [401, 404]) { const r = await go([AT], { world: { video: status } });
    assert.equal(r.code, 0); assert.match(r.out, /not public yet/); assert.equal(r.created.length, 0); }
  const unknown = await go([AT], { world: { video: 503 } });
  assert.equal(unknown.code, 0); assert.match(unknown.out, /could not find out/); assert.equal(unknown.created.length, 0);
});

test("a refused login, a missing password and a refused post each say so and exit 1", async () => {
  const refused = await go([AT], { world: { login: 401 } });
  assert.equal(refused.code, 1); assert.match(refused.out, /refused the login for zenithboard\.bsky\.social \(HTTP 401 AuthenticationRequired\)/); assert.equal(refused.created.length, 0);
  const none = await go([AT], {}, {});
  assert.equal(none.code, 1); assert.match(none.out, /BLUESKY_APP_PASSWORD is not set/); assert.equal(none.calls.length, 0);
  const no = await go([AT], { world: { create: 400 } });
  assert.equal(no.code, 1); assert.match(no.out, /did not take the post \(HTTP 400 InvalidRequest\)/);
});

test("a dry run, a listing and an empty slot ask the network nothing", async () => {
  const dry = await go([AT, "--dry-run"]);
  assert.equal(dry.code, 0); assert.match(dry.out, /Would post short-one/); assert.equal(dry.calls.length, 0);
  const env = await go([], {}, { DRY_RUN: "true", NOW: "2027-02-02T18:16:00+01:00" });
  assert.match(env.out, /Would post short-one/); assert.equal(env.calls.length, 0);
  const list = await go(["--list", AT]);
  assert.match(list.out, /DUE\s+2027-02-02T18:15:00\+01:00\s+short-one/); assert.match(list.out, /later\s+2027-02-04/); assert.equal(list.calls.length, 0);
  const quiet = await go(["--now=2027-02-03T15:00:00+01:00"]);
  assert.equal(quiet.code, 0); assert.match(quiet.out, /Nothing due now\. Next: note-two/); assert.equal(quiet.calls.length, 0);
  const over = await go(["--now=2027-03-01T00:00:00Z"]);
  assert.match(over.out, /no later entry/);
});

test("the login check signs in, says who, and posts nothing", async () => {
  const r = await go(["--check-login"]);
  assert.equal(r.code, 0); assert.match(r.out, /Login works: zenithboard\.bsky\.social \(did:plc:test\)\. Nothing posted\./);
  assert.deepEqual(r.calls.map((c) => new URL(c.url).pathname), ["/xrpc/com.atproto.server.createSession"]);
});

test("a time that is not a time, a broken calendar and a plain-http service stop before anything", async () => {
  assert.equal((await go(["--now=tomorrow"])).code, 1);
  const root = await fixture(); await writeFile(path.join(root, CALENDAR), "{ not json");
  const broken = await go([AT], { root }); assert.equal(broken.code, 1); assert.equal(broken.calls.length, 0);
  const http = await go([AT], {}, { BLUESKY_APP_PASSWORD: PASSWORD, BLUESKY_SERVICE: "http://bsky.social" });
  assert.equal(http.code, 1); assert.equal(http.calls.length, 0);
});

test("a record is the text, its language, its links and its card", () => {
  const rec = buildRecord(NOTE, Date.parse("2027-02-04T17:15:00Z"));
  assert.deepEqual(Object.keys(rec), ["$type", "text", "createdAt", "langs", "facets"]);
  assert.equal(rec.createdAt, "2027-02-04T17:15:00.000Z");
  assert.equal(buildRecord(ENTRY, 0).embed.external.thumb, undefined);
});
