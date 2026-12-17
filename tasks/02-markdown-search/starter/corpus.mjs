// Deterministic synthetic blog corpus used for testing and benchmarking the search index.
// makeCorpus(count, seed) always returns the same posts for the same arguments.

export const WORDS = (
  "the a of and to in is for on with that this it as by from at be are or an was can not you we " +
  "your our but all more when how one if will about which their they into use new also each than " +
  "system server client request response cache index query table column row record schema database " +
  "storage disk memory thread process queue worker job task event stream buffer socket packet header " +
  "token parser lexer compiler runtime module package bundle import export function closure promise " +
  "async await callback error exception retry timeout latency throughput benchmark profile trace metric " +
  "log journal snapshot backup restore replica leader follower cluster shard partition node edge graph " +
  "tree branch merge commit rebase patch diff review release deploy rollout canary config secret key " +
  "hash cipher signature certificate session cookie header route handler middleware template render " +
  "layout style theme color font image video audio upload download network proxy gateway balancer " +
  "container image volume mount kernel driver device sensor signal battery power clock timer interval " +
  "window frame canvas pixel vector matrix tensor model training dataset sample label feature weight " +
  "garden river mountain harbor lantern meadow orchard pebble thunder violet walnut willow canyon " +
  "glacier island maple meteor nebula opal prairie quartz saffron tundra valley zephyr ember falcon " +
  "heron juniper kestrel lotus marble nectar otter pepper quill raven sable thistle umber velvet " +
  "simple fast slow careful robust fragile tiny huge quiet loud early late better worse modern legacy " +
  "write read ahead behind before after inside outside across through between under over again"
).split(" ");

const SYLLABLES = ["ka", "lo", "mi", "ren", "tu", "vas", "pel", "dor", "qui", "zan", "bri", "fo", "gal", "hes", "jun", "ny", "ost", "par", "sel", "tor", "ula", "vin", "wex", "yar", "cor", "dil", "em", "fy", "gro", "ith"];

/** Rarer topic vocabulary: deterministic pseudo-words built from syllables. */
export const LEXICON = (() => {
  const out = new Set();
  const n = SYLLABLES.length;
  for (let i = 0; out.size < 3000; i++) {
    const a = SYLLABLES[i % n];
    const b = SYLLABLES[Math.floor(i / n) % n];
    const c = i >= n * n ? SYLLABLES[(Math.floor(i / (n * n)) * 7 + i) % n] : "";
    out.add(a + b + c);
  }
  return [...out];
})();

export const TAGS = ["databases", "javascript", "devops", "design", "performance", "security", "testing", "networking", "career", "tooling"];

function rng(seed) {
  let x = (seed >>> 0) || 0x9e3779b9;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

function maker(seed) {
  const r = rng(seed);
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  // Each post has a few topic words from the large lexicon; filler words are skewed so that
  // the front of WORDS is very common and the tail is rarer.
  const topics = Array.from({ length: 6 }, () => LEXICON[Math.floor(LEXICON.length * r() ** 1.3)]);
  const word = () => (r() < 0.12 ? pick(topics) : WORDS[Math.floor(WORDS.length * r() ** 2.5)]);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  return { r, int, pick, word, cap, topics };
}

function sentence(m) {
  const parts = [];
  const n = m.int(5, 12);
  for (let i = 0; i < n; i++) {
    let w = m.word();
    const roll = m.r();
    if (roll < 0.04) w = `*${w}*`;
    else if (roll < 0.07) w = `**${w}**`;
    else if (roll < 0.10) w = `\`${w}\``;
    else if (roll < 0.13) w = `[${w} ${m.word()}](https://example.com/${m.word()}/${m.int(1, 999)})`;
    else if (roll < 0.14) w = `<b>${w}</b>`;
    parts.push(w);
  }
  const s = parts.join(" ");
  return (s[0] === "*" || s[0] === "`" || s[0] === "[" || s[0] === "<" ? s : m.cap(s)) + ".";
}

function paragraph(m) {
  return Array.from({ length: m.int(2, 4) }, () => sentence(m)).join(" ");
}

function body(m) {
  const out = [paragraph(m)];
  const sections = m.int(2, 4);
  for (let s = 0; s < sections; s++) {
    out.push(`${m.r() < 0.8 ? "##" : "###"} ${m.cap(m.word())} ${m.word()} ${m.word()}`);
    out.push(paragraph(m));
    const roll = m.r();
    if (roll < 0.25) {
      out.push(Array.from({ length: m.int(2, 4) }, () => `- ${m.word()} ${m.word()} ${m.word()}`).join("\n"));
    } else if (roll < 0.45) {
      out.push(["```js", `const ${m.word()} = await ${m.word()}("${m.word()}");`, `${m.word()}.${m.word()}(${m.int(1, 99)});`, "```"].join("\n"));
    } else if (roll < 0.55) {
      out.push(`> ${sentence(m)}`);
    }
    if (m.r() < 0.35) out.push(paragraph(m));
  }
  if (m.r() < 0.06) out.push(`<script>alert("${m.word()}")</script>`);
  if (m.r() < 0.05) out.push(`<div class="note">${sentence(m)}</div>`);
  return out.join("\n\n");
}

export function makePost(i, seed = 2026) {
  const m = maker((seed * 100_003 + i * 7_919) >>> 0);
  const titleWords = [m.topics[0], ...Array.from({ length: m.int(2, 6) }, () => m.word())];
  const title = titleWords.map(m.cap).join(" ");
  const slug = `${titleWords.join("-")}-${i}`;
  const year = 2018 + (i % 8);
  const date = `${year}-${String(m.int(1, 12)).padStart(2, "0")}-${String(m.int(1, 28)).padStart(2, "0")}`;
  const tags = [...new Set(Array.from({ length: m.int(1, 3) }, () => m.pick(TAGS)))];
  return { slug, title, date, tags, body: body(m) };
}

export function makeCorpus(count = 1000, seed = 2026) {
  return Array.from({ length: count }, (_, i) => makePost(i, seed));
}

/** The same post rendered as a Markdown file with frontmatter. */
export function toMarkdown(post) {
  return `---\ntitle: ${post.title}\nslug: ${post.slug}\ndate: ${post.date}\ntags: [${post.tags.join(", ")}]\n---\n\n${post.body}\n`;
}
