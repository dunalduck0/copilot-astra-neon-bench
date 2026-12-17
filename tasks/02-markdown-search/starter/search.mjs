// Blog search. Posts look like { slug, title, date, tags, body } where body is Markdown.

function stripMarkdown(md) {
  return md
    .replace(/^#+ /gm, "")
    .replace(/\*\*/g, "")
    .replace(/\n+/g, " ");
}

export function createIndex(posts = []) {
  const docs = new Map();
  for (const post of posts) docs.set(post.slug, post);

  return {
    add(post) {
      docs.set(post.slug, post);
    },

    remove(slug) {
      return docs.delete(slug);
    },

    get size() {
      return docs.size;
    },

    search(query, { limit = 10 } = {}) {
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      if (terms.length === 0) return [];
      const results = [];
      for (const post of docs.values()) {
        const text = stripMarkdown(post.title + "\n" + post.body).toLowerCase();
        let score = 0;
        for (const term of terms) {
          if (text.includes(term)) score++;
        }
        if (score > 0) {
          const body = stripMarkdown(post.body);
          const at = Math.max(0, body.toLowerCase().indexOf(terms[0]));
          results.push({ slug: post.slug, title: post.title, score, snippet: body.slice(Math.max(0, at - 80), at + 160) });
        }
      }
      results.sort((a, b) => b.score - a.score);
      return results.slice(0, limit);
    },
  };
}
