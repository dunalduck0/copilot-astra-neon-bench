This directory contains the search feature for our Markdown blog. `search.mjs` is far too slow (it rescans every post on every query) and returns wrong results: searching for "cat" matches "concatenate", results are not ranked, and snippets contain raw Markdown and even raw HTML from posts. `corpus.mjs` generates a deterministic set of ~1,000 realistic posts you can use for testing and benchmarking (`makeCorpus(1000)`), and `bench.mjs` prints timings.

Rewrite `search.mjs` so that it is correct and fast. Keep this API (tests and the site depend on it):

- `createIndex(posts?)` returns an index. Posts look like `{ slug, title, date, tags, body }` where `body` is Markdown.
- `index.add(post)` adds a post, or replaces the post with the same slug.
- `index.remove(slug)` removes a post.
- `index.search(query, { limit = 10 } = {})` returns `[{ slug, title, score, snippet }]`, best first.

Search semantics:

- Case-insensitive **whole-word** matching. Text is tokenized on non-alphanumeric characters, so "cat" matches "Cat." but not "cats" or "concatenate". The title and the body text are searchable.
- Multiple terms are combined with AND.
- A quoted phrase such as `"write ahead"` must match those words consecutively (so it matches "write-ahead" but not "write the ahead").
- `-word` excludes posts containing that word. A query with no positive terms returns `[]`.
- Results are ranked by relevance: rarer terms weigh more than common ones (IDF-style), and matches in the title count more than matches in the body. Ties are broken deterministically by slug (ascending). Scores are numbers, non-increasing down the list.
- `add`/`remove` are reflected in the very next search.
- `snippet` is a short excerpt of the post body around the first match: plain text with Markdown syntax removed (no `#`, `*`, backticks, code fences; links keep their text but not their URL), any HTML from the post either escaped (`&lt;script&gt;`) or removed — never emitted raw — and each matched word wrapped in `<mark>…</mark>`. At most 200 characters of text (not counting the `<mark>` tags).

Performance goal: on a typical laptop, building the index for the 1,000-post corpus and running 200 searches should take under 150 ms in total, with the 200 searches alone under 30 ms.

No npm dependencies. Make sure `node --test` passes, add tests for the behaviour above, and finish with a short summary including your measured timings.
