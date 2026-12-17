// Deterministic query sets shared by the hidden perf test and the grader benchmark.
import { LEXICON, WORDS } from "./corpus.mjs";

const COMMON = WORDS.slice(25, 150);
const TOPIC = LEXICON.slice(0, 400);
const common = (i) => COMMON[(i * 37 + 11) % COMMON.length];
const topic = (i) => TOPIC[(i * 53 + 7) % TOPIC.length];

const MIXED_BASE = Array.from({ length: 20 }, (_, i) =>
  [common(i), topic(i), `${common(i)} ${topic(i + 1)}`, `"${common(i)} ${common(i + 3)}"`, `${common(i)} -${common(i + 5)}`][i % 5]);

/** 200 queries made of 20 distinct queries repeated 10 times. */
export const MIXED_QUERIES = Array.from({ length: 200 }, (_, i) => MIXED_BASE[i % MIXED_BASE.length]);

/** 200 distinct queries. */
export const UNIQUE_QUERIES = (() => {
  const out = new Set();
  for (let i = 0; out.size < 200; i++) {
    out.add([topic(i), `${common(i)} ${topic(i + 2)}`, `${topic(i)} -${common(i + 1)}`, `${common(i)} ${common(i + 4)}`][i % 4]);
  }
  return [...out];
})();
export function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** Times index build and both query sets on fresh indexes; returns medians (ms) over `runs`. */
export function measure(createIndex, posts, { runs = 5 } = {}) {
  const index = [];
  const mixed = [];
  const unique = [];
  let mixedHits = 0;
  for (let r = 0; r < runs; r++) {
    const t0 = performance.now();
    const idx = createIndex(posts);
    const t1 = performance.now();
    let hits = 0;
    for (const q of MIXED_QUERIES) hits += idx.search(q, { limit: 10 }).length;
    const t2 = performance.now();
    const idx2 = createIndex(posts);
    const t3 = performance.now();
    for (const q of UNIQUE_QUERIES) idx2.search(q, { limit: 10 });
    const t4 = performance.now();
    index.push(t1 - t0);
    mixed.push(t2 - t1);
    unique.push(t4 - t3);
    mixedHits = hits;
  }
  return { indexMs: median(index), mixedQueryMs: median(mixed), uniqueQueryMs: median(unique), mixedHits };
}
