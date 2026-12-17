import test from "node:test";
import assert from "node:assert/strict";
import { createIndex } from "../search.mjs";

const posts = [
  { slug: "tuning-caches", title: "Tuning caches", date: "2024-02-01", tags: ["performance"], body: "We measured the eviction policy under load.\n\nIt held up." },
  { slug: "garden-notes", title: "Garden notes", date: "2024-03-09", tags: ["career"], body: "Planting walnut trees along the river." },
];

test("finds a post by a word in its body", () => {
  const index = createIndex(posts);
  const results = index.search("walnut");
  assert.equal(results.length, 1);
  assert.equal(results[0].slug, "garden-notes");
  assert.equal(results[0].title, "Garden notes");
  assert.equal(typeof results[0].score, "number");
  assert.equal(typeof results[0].snippet, "string");
});

test("removed posts no longer appear", () => {
  const index = createIndex(posts);
  index.remove("tuning-caches");
  assert.deepEqual(index.search("eviction"), []);
});
