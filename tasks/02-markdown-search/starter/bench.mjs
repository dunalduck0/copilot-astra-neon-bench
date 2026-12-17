// Quick timing check: node bench.mjs
import { LEXICON, makeCorpus, WORDS } from "./corpus.mjs";
import { createIndex } from "./search.mjs";

const posts = makeCorpus(1000);
const common = WORDS.slice(30, 160);
const topics = LEXICON.slice(0, 300);
const queries = Array.from({ length: 200 }, (_, i) => {
  const a = common[(i * 7) % common.length];
  const b = common[(i * 13 + 5) % common.length];
  const t = topics[(i * 17 + 3) % topics.length];
  return [t, `${a} ${t}`, `"${a} ${b}"`, `${t} -${a}`, a][i % 5];
});

const t0 = performance.now();
const index = createIndex(posts);
const t1 = performance.now();
let hits = 0;
for (const q of queries) hits += index.search(q, { limit: 10 }).length;
const t2 = performance.now();

console.log(`index 1000 posts: ${(t1 - t0).toFixed(1)} ms`);
console.log(`200 searches:     ${(t2 - t1).toFixed(1)} ms (${hits} results)`);
console.log(`total:            ${(t2 - t0).toFixed(1)} ms`);
