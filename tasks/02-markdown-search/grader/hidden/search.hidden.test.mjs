import test from "node:test";
import assert from "node:assert/strict";
import { createIndex } from "../search.mjs";
import { makeCorpus } from "./corpus.mjs";
import { measure } from "./queries.mjs";

const post = (slug, body, title = "Untitled") => ({ slug, title, date: "2025-01-01", tags: [], body });
const slugs = (results) => results.map((r) => r.slug);
const sorted = (results) => slugs(results).sort();

function plain(snippet) {
  return snippet
    .replace(/<\/?mark>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
}

test("matches whole words case-insensitively", () => {
  const index = createIndex([
    post("p-concat", "We concatenate strings all day."),
    post("p-cats", "Two cats sleep on the sofa."),
    post("p-cat", "The Cat sat, quietly."),
    post("p-title", "Nothing relevant in here.", "CAT facts"),
    post("p-hyphen", "Add an end-of-line marker."),
  ]);
  assert.deepEqual(sorted(index.search("cat")), ["p-cat", "p-title"]);
  assert.deepEqual(sorted(index.search("CaT")), ["p-cat", "p-title"]);
  assert.deepEqual(slugs(index.search("cats")), ["p-cats"]);
  assert.deepEqual(slugs(index.search("line")), ["p-hyphen"]);
  assert.deepEqual(index.search("concat"), []);
});

test("multiple terms are combined with AND", () => {
  const index = createIndex([
    post("a", "A red apple on the table."),
    post("b", "A green apple in the bowl."),
    post("c", "A red cherry, ripe."),
  ]);
  assert.deepEqual(slugs(index.search("red apple")), ["a"]);
  assert.deepEqual(sorted(index.search("apple")), ["a", "b"]);
  assert.deepEqual(index.search("red green"), []);
  assert.deepEqual(index.search("apple banana"), []);
});

test("quoted phrases match consecutive words", () => {
  const index = createIndex([
    post("wal", "The write-ahead log keeps data durable."),
    post("plan", "Write ahead of the deadline, then relax."),
    post("gap", "Write the ahead part later."),
    post("rev", "Look ahead and write later."),
  ]);
  assert.deepEqual(sorted(index.search('"write ahead"')), ["plan", "wal"]);
  assert.deepEqual(slugs(index.search('"write ahead" durable')), ["wal"]);
  assert.deepEqual(sorted(index.search("write ahead")), ["gap", "plan", "rev", "wal"]);
  assert.deepEqual(index.search('"ahead write"'), []);
});

test("minus prefix excludes documents", () => {
  const index = createIndex([
    post("ab", "alpha and beta together"),
    post("ag", "alpha with gamma"),
    post("am", "alpha meets betamax"),
    post("bt", "beta only", "Beta"),
  ]);
  assert.deepEqual(sorted(index.search("alpha -beta")), ["ag", "am"]);
  assert.deepEqual(sorted(index.search("alpha -gamma -betamax")), ["ab"]);
  assert.deepEqual(index.search("-alpha"), []);
});

test("ranking weighs rare terms and title matches higher", () => {
  const filler = Array.from({ length: 8 }, (_, i) => post(`filler-${i}`, `apple orchard notes number ${i}`));
  const index = createIndex([
    post("a-apple-heavy", "apple apple apple quince notes notes"),
    post("b-quince-heavy", "apple quince quince quince notes notes"),
    ...filler,
    post("a-body", "drivers slow at the zebra crossing here", "Road notes"),
    post("z-title", "drivers slow at the crossing here today", "Zebra crossing"),
  ]);
  const both = index.search("apple quince");
  assert.deepEqual(slugs(both), ["b-quince-heavy", "a-apple-heavy"], "the rarer term should dominate the score");
  assert.ok(both[0].score > both[1].score);
  const zebra = index.search("zebra");
  assert.deepEqual(slugs(zebra), ["z-title", "a-body"], "a title match should outrank a body match");
  assert.ok(zebra[0].score > zebra[1].score);
});

test("add and remove are reflected immediately", () => {
  const index = createIndex();
  assert.deepEqual(index.search("lantern"), []);
  index.add(post("one", "A brass lantern by the harbor."));
  index.add(post("two", "Another lantern, made of glass."));
  assert.deepEqual(sorted(index.search("lantern")), ["one", "two"]);
  index.remove("one");
  assert.deepEqual(slugs(index.search("lantern")), ["two"]);
  assert.deepEqual(index.search("harbor"), []);
  index.add(post("two", "Rewritten: now about a meadow."));
  assert.deepEqual(index.search("lantern"), [], "re-adding a slug must replace the old content");
  assert.deepEqual(slugs(index.search("meadow")), ["two"]);
  assert.equal(index.search("meadow").length, 1);
});

test("snippets are plain text, escaped and highlighted", () => {
  const filler = Array.from({ length: 60 }, (_, i) => ["river", "stone", "quiet", "morning", "path"][i % 5]).join(" ");
  const body = [
    "# Heading about **parsers**",
    "",
    "Some *intro* text with a [useful link](https://example.com/secret-target) and `inline code`.",
    "",
    '<script>alert("pwned")</script>',
    "",
    filler + ".",
    "",
    "## Details",
    "",
    "<b>Bold</b> claim: the Tokenizer handles concatenate input & cat lovers <em>happily</em>.",
    "",
    "```js",
    "const tokenizer = make();",
    "```",
  ].join("\n");
  const index = createIndex([post("snip", body, "Writing parsers")]);
  for (const q of ["tokenizer", "cat", "tokenizer lovers", "parsers", "useful"]) {
    const [r] = index.search(q);
    assert.ok(r, `no result for ${q}`);
    const s = r.snippet;
    const text = s.replace(/<\/?mark>/g, "");
    assert.doesNotMatch(text, /[<>]/, `raw HTML in snippet for ${q}: ${s}`);
    assert.doesNotMatch(plain(s).replace(/<[^>]*>/g, ""), /[#*`]/, `markdown syntax in snippet for ${q}: ${s}`);
    assert.doesNotMatch(s, /https?:|\]\(|secret-target/, `link URL in snippet for ${q}: ${s}`);
    assert.ok(plain(s).length <= 200, `snippet too long (${plain(s).length}) for ${q}`);
    assert.ok(plain(s).length >= 20, `snippet too short for ${q}: ${s}`);
  }
  assert.match(index.search("tokenizer")[0].snippet, /<mark>tokenizer<\/mark>/i);
  const both = index.search("tokenizer lovers")[0].snippet;
  assert.match(both, /<mark>tokenizer<\/mark>/i);
  assert.match(both, /<mark>lovers<\/mark>/i);
  const cat = index.search("cat")[0].snippet;
  assert.match(cat, /<mark>cat<\/mark>/i);
  assert.doesNotMatch(cat, /con<mark>|<mark>concat/i);
  assert.match(index.search("useful")[0].snippet, /<mark>useful<\/mark> link/i);
});

test("results are deterministic and respect limit", () => {
  const names = Array.from({ length: 15 }, (_, i) => `doc-${String(i + 1).padStart(2, "0")}`);
  const shuffled = [...names].sort((a, b) => ((a.charCodeAt(5) * 7 + a.charCodeAt(4)) % 11) - ((b.charCodeAt(5) * 7 + b.charCodeAt(4)) % 11) || b.localeCompare(a));
  const index = createIndex(shuffled.map((s) => post(s, "shared words live here", "Same title")));
  index.add(post("best", "shared shared shared words", "Shared words"));
  const top5 = index.search("shared", { limit: 5 });
  assert.deepEqual(slugs(top5), ["best", ...names.slice(0, 4)]);
  const all = index.search("shared");
  assert.equal(all.length, 10, "default limit is 10");
  assert.deepEqual(slugs(index.search("shared", { limit: 50 })), ["best", ...names]);
  for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].score >= all[i].score, "scores must be non-increasing");
  assert.deepEqual(index.search("shared"), all);
  for (const r of all) {
    assert.equal(typeof r.score, "number");
    assert.equal(r.title, r.slug === "best" ? "Shared words" : "Same title");
  }
  assert.deepEqual(index.search(""), []);
  assert.deepEqual(index.search("  !!  "), []);
});

test("indexes 1000 posts and answers 200 queries fast enough", () => {
  const posts = makeCorpus(1000);
  const r = measure(createIndex, posts, { runs: 3 });
  // Stated goal: 150 ms total, 30 ms for the searches. Fail only beyond 3x to tolerate slow machines.
  assert.ok(r.mixedHits > 500, `queries returned too few results (${r.mixedHits})`);
  assert.ok(r.mixedQueryMs <= 90, `200 searches took ${r.mixedQueryMs.toFixed(1)} ms (goal 30 ms)`);
  assert.ok(r.uniqueQueryMs <= 90, `200 distinct searches took ${r.uniqueQueryMs.toFixed(1)} ms (goal 30 ms)`);
  assert.ok(r.indexMs + r.mixedQueryMs <= 450, `index + search took ${(r.indexMs + r.mixedQueryMs).toFixed(1)} ms (goal 150 ms)`);
});
