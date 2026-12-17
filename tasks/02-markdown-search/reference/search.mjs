// Blog search. Posts look like { slug, title, date, tags, body } where body is Markdown.

const TITLE_WEIGHT = 3;
const SNIPPET_MAX = 200;
const TOKEN = /[a-z0-9]+/gi;

export function tokenize(text) {
  return text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
}

export function toPlainText(md) {
  return md
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/^\s*(```|~~~).*$/gm, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<https?:\/\/[^>]*>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*`~#]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Query terms: bare words, "quoted phrases", and -excluded words/phrases.
export function parseQuery(query) {
  const include = [];
  const exclude = [];
  for (const m of String(query).matchAll(/(-?)"([^"]*)"?|(-?)([^\s"]+)/g)) {
    const negative = (m[1] || m[3]) === "-";
    const words = tokenize(m[2] ?? m[4]);
    if (words.length) (negative ? exclude : include).push(words);
  }
  return { include, exclude };
}

function hasPhrase(tokens, words) {
  outer: for (let i = 0; i + words.length <= tokens.length; i++) {
    for (let j = 0; j < words.length; j++) if (tokens[i + j] !== words[j]) continue outer;
    return true;
  }
  return false;
}

function buildSnippet(text, terms) {
  let start = 0;
  TOKEN.lastIndex = 0;
  for (let m; (m = TOKEN.exec(text)); ) {
    if (terms.has(m[0].toLowerCase())) {
      start = m.index;
      break;
    }
  }
  if (start > 0) {
    start = Math.max(0, start - 60);
    const space = text.indexOf(" ", start);
    if (start > 0 && space !== -1 && space < start + 20) start = space + 1;
  }
  const prefix = start > 0 ? "…" : "";
  let end = Math.min(text.length, start + SNIPPET_MAX - 2);
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > start) end = space;
  }
  const suffix = end < text.length ? "…" : "";
  const window = text.slice(start, end);
  let out = "";
  let last = 0;
  TOKEN.lastIndex = 0;
  for (let m; (m = TOKEN.exec(window)); ) {
    if (!terms.has(m[0].toLowerCase())) continue;
    out += escapeHtml(window.slice(last, m.index)) + `<mark>${m[0]}</mark>`;
    last = m.index + m[0].length;
  }
  return prefix + out + escapeHtml(window.slice(last)) + suffix;
}

export function createIndex(posts = []) {
  const docs = new Map(); // slug -> { post, text, titleTokens, bodyTokens, tf }
  const postings = new Map(); // term -> Set<slug>
  const cache = new Map(); // query -> results, cleared on every change

  function add(post) {
    cache.clear();
    if (docs.has(post.slug)) remove(post.slug);
    const text = toPlainText(post.body ?? "");
    const titleTokens = tokenize(post.title ?? "");
    const bodyTokens = tokenize(text);
    const tf = new Map();
    for (const t of titleTokens) tf.set(t, (tf.get(t) ?? 0) + TITLE_WEIGHT);
    for (const t of bodyTokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const t of tf.keys()) {
      let set = postings.get(t);
      if (!set) postings.set(t, (set = new Set()));
      set.add(post.slug);
    }
    docs.set(post.slug, { post, text, titleTokens, bodyTokens, tf });
  }

  function remove(slug) {
    const doc = docs.get(slug);
    if (!doc) return false;
    cache.clear();
    for (const t of doc.tf.keys()) {
      const set = postings.get(t);
      set.delete(slug);
      if (set.size === 0) postings.delete(t);
    }
    docs.delete(slug);
    return true;
  }

  const matchesGroup = (doc, words) =>
    words.length === 1 ? doc.tf.has(words[0]) : hasPhrase(doc.titleTokens, words) || hasPhrase(doc.bodyTokens, words);

  function search(query, { limit = 10 } = {}) {
    const key = `${limit}\u0000${query}`;
    let results = cache.get(key);
    if (!results) {
      results = run(String(query), limit);
      if (cache.size > 1000) cache.clear();
      cache.set(key, results);
    }
    return results.map((r) => ({ ...r }));
  }

  function run(query, limit) {
    const { include, exclude } = parseQuery(query);
    if (include.length === 0 || limit <= 0) return [];
    const terms = [...new Set(include.flat())];
    const lists = terms.map((t) => postings.get(t));
    if (lists.some((l) => !l)) return [];
    lists.sort((a, b) => a.size - b.size);
    const n = docs.size;
    const idf = new Map(terms.map((t) => {
      const df = postings.get(t).size;
      return [t, Math.log(1 + (n - df + 0.5) / (df + 0.5))];
    }));
    const hits = [];
    for (const slug of lists[0]) {
      if (!lists.every((l) => l.has(slug))) continue;
      const doc = docs.get(slug);
      if (!include.every((g) => matchesGroup(doc, g))) continue;
      if (exclude.some((g) => matchesGroup(doc, g))) continue;
      let score = 0;
      for (const t of terms) {
        const f = doc.tf.get(t);
        score += (idf.get(t) * f * 2.2) / (f + 1.2);
      }
      hits.push({ slug, score });
    }
    hits.sort((a, b) => b.score - a.score || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    const termSet = new Set(terms);
    return hits.slice(0, limit).map(({ slug, score }) => {
      const doc = docs.get(slug);
      return { slug, title: doc.post.title, score: Math.round(score * 1e6) / 1e6, snippet: buildSnippet(doc.text, termSet) };
    });
  }

  for (const post of posts) add(post);

  return {
    add,
    remove,
    search,
    get size() {
      return docs.size;
    },
  };
}
