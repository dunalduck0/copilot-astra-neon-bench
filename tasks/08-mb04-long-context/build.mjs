// Deterministic generator for the long-context corpus: 27 synthetic blog posts
// from a fictional engineering blog, concatenated into generated/corpus.md.
// Filler prose comes from original templates + word lists driven by a seeded PRNG;
// the facts needed for the questions are planted from facts.mjs.
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { BLOG, FORBIDDEN, POSTS } from "./facts.mjs";

export const TARGET_BYTES = 430_000;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = {
  system: ["the dispatch grid", "the courier app", "the billing screens", "the route planner", "the docs site", "the label printer bridge", "the warehouse dashboard", "the customer portal", "the rates calculator", "the driver onboarding flow", "the proof-of-delivery uploader", "the admin console", "the notification templates", "the depot check-in kiosk", "the returns workflow", "the parcel tracking widget", "the support inbox tooling", "the address validation step"],
  team: ["the platform group", "the web team", "the mobile team", "the data team", "the depot tools crew", "support engineering", "the design systems folks", "the integrations squad", "two people from finance", "our newest hires"],
  tool: ["Lintel", "Quayside", "Ferrous", "Saltmarsh", "Bramblekit", "Copperline", "Tessellate", "Mossgate", "Pinwheel", "Driftwood", "Larchmont", "Ochre"],
  practice: ["pairing on the first draft", "writing the rollback plan before the change", "keeping pull requests small enough to review over coffee", "recording a short demo for the reviewers", "naming an owner in the design note", "running the smoke suite locally before pushing", "adding the dashboard before the feature", "booking a thirty-minute review instead of a long thread", "writing the user-facing changelog entry first", "deleting the old code path in the same week"],
  metric: ["build time", "bundle size", "error rate", "time to first render", "checkout completion", "support ticket volume", "deploy frequency", "test flakiness", "median review time", "crash-free sessions", "on-time delivery scans", "form abandonment"],
  adj: ["fragile", "slow", "confusing", "noisy", "surprisingly pleasant", "brittle", "tedious", "reasonable", "opaque", "predictable", "awkward", "dependable"],
  feeling: ["relieved", "a little embarrassed", "cautiously optimistic", "tired but happy", "unsure", "convinced", "pleasantly surprised", "skeptical at first"],
  when: ["on a Tuesday afternoon", "during the spring planning week", "right before a long weekend", "the morning after a quiet deploy", "halfway through the quarter", "in the last sprint of the month", "on a slow Friday", "during a depot visit"],
  thing: ["the retry logic", "the error messages", "the onboarding checklist", "the release checklist", "the staging environment", "the fixture data", "the component library", "the access request form", "the shared lint config", "the incident template", "the API docs", "the test helpers", "the alert routing rules", "the translation files"],
  person: ["a driver in Leeds", "a depot manager", "someone on the support desk", "a new engineer", "our product lead", "a customer with three warehouses", "the finance team", "a contractor who joined for a month"],
  verb: ["rewrote", "simplified", "documented", "split up", "deleted most of", "measured", "replaced", "untangled", "moved", "audited", "renamed", "tested"],
};

const HEADINGS = ["Where we started", "What hurt", "The first attempt", "What we changed", "Numbers worth sharing", "Things that surprised us", "What we would do differently", "Open questions", "Rolling it out", "How we measured it", "The boring parts", "Next steps", "Trade-offs", "A note on tooling", "Who helped", "Small wins", "The part nobody enjoyed", "Lessons for next time", "Context for newcomers", "What we left alone"];

function makeRng(seed) {
  const r = mulberry32(seed);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const two = (arr) => { const i = Math.floor(r() * arr.length); const j = (i + 1 + Math.floor(r() * (arr.length - 1))) % arr.length; return [arr[i], arr[j]]; };
  return { r, pick, int, two };
}

const SENTENCES = [
  (g) => `We ${g.pick(W.verb)} ${g.pick(W.thing)} for ${g.pick(W.system)} ${g.pick(W.when)}, and nobody missed the old version.`,
  (g) => `For a long time ${g.pick(W.system)} felt ${g.pick(W.adj)}, mostly because ${g.pick(W.thing)} had grown without a clear owner.`,
  (g) => `${cap(g.pick(W.team))} pointed out that ${g.pick(W.metric)} had drifted by about ${g.int(4, 38)} percent over ${g.int(2, 9)} months.`,
  (g) => `The fix was not clever: it was mostly ${g.pick(W.practice)}.`,
  (g) => `When ${g.pick(W.person)} reported the problem, we could reproduce it in ${g.int(2, 15)} minutes, which already felt like progress.`,
  (g) => `We tried ${g.pick(W.tool)} first, and it was ${g.pick(W.adj)} enough that we kept looking.`,
  (g) => `${cap(g.pick(W.tool))} ended up doing the job, although it needed ${g.int(2, 6)} small patches before it fit our setup.`,
  (g) => `Looking back, we were ${g.pick(W.feeling)} about how much ${g.pick(W.thing)} mattered.`,
  (g) => `The change touched ${g.int(3, 41)} files and took ${g.int(2, 11)} days from first draft to merge.`,
  (g) => `None of this needed a new framework; it needed someone to sit with ${g.pick(W.thing)} for an afternoon.`,
  (g) => `Our rule of thumb now is simple: if ${g.pick(W.metric)} moves by more than ${g.int(3, 15)} percent, someone writes it up.`,
  (g) => { const [a, b] = g.two(W.team); return `${cap(a)} and ${b} disagreed about the approach for a while, and the disagreement made the result better.`; },
  (g) => `We kept a running list of every complaint about ${g.pick(W.system)}, and ${g.int(6, 30)} of them traced back to ${g.pick(W.thing)}.`,
  (g) => `It is tempting to blame ${g.pick(W.tool)} for this, but the real issue was how we had configured it.`,
  (g) => `The old approach worked fine for ${g.int(2, 6)} depots and fell apart once we passed ${g.int(12, 60)}.`,
  (g) => `We measured ${g.pick(W.metric)} before and after, and the difference was large enough to stop arguing about it.`,
  (g) => `A surprising amount of the work was ${g.pick(W.practice)}, which is not the sort of thing that shows up in a demo.`,
  (g) => `If you are new here, the short version is that ${g.pick(W.system)} used to depend on ${g.pick(W.thing)} in ways nobody had written down.`,
  (g) => `We shipped the first version behind a flag to ${g.int(5, 25)} percent of users and watched ${g.pick(W.metric)} for a week.`,
  (g) => `The most useful feedback came from ${g.pick(W.person)}, who used ${g.pick(W.system)} in a way none of us had considered.`,
  (g) => `Every review comment that started with "why" turned into a line in the design note.`,
  (g) => `We did not get everything right; ${g.pick(W.thing)} still has rough edges that we have decided to live with.`,
  (g) => `The second attempt was smaller than the first, and that was the point.`,
  (g) => `By the end, ${g.pick(W.metric)} was back where it had been ${g.int(2, 4)} years ago, with half the moving parts.`,
  (g) => `We wrote ${g.int(8, 64)} new tests along the way, most of them for cases that had already bitten us once.`,
  (g) => `${cap(g.pick(W.person))} asked whether we could make ${g.pick(W.system)} less ${g.pick(W.adj)}, and that question shaped the whole project.`,
  (g) => `Nobody on the team enjoys ${g.pick(W.practice)}, but it has saved us more than once.`,
  (g) => `The ${g.pick(W.tool)} integration was the riskiest part, so we did it first.`,
  (g) => { const [a, b] = g.two(W.team); return `There is still a debate about whether ${g.pick(W.thing)} belongs to ${a} or ${b}.`; },
  (g) => `A week later, ${g.pick(W.metric)} had settled and the support channel was quiet again.`,
  (g) => `We timeboxed the investigation to ${g.int(2, 5)} days and agreed to stop if it did not pay off.`,
  (g) => `What made the difference was ${g.pick(W.practice)}, not any particular tool.`,
  (g) => `The numbers are not dramatic, but a ${g.int(6, 31)} percent improvement in ${g.pick(W.metric)} adds up across a year.`,
  (g) => `Our depots run on thin margins, so anything that makes ${g.pick(W.system)} ${g.pick(["faster", "clearer", "calmer", "easier to trust"])} is worth doing.`,
  (g) => `We still have the spreadsheet from that week, and it is not flattering.`,
  (g) => `${cap(g.pick(W.team))} volunteered to own ${g.pick(W.thing)} going forward, which settled a question that had been open since ${2019 + g.int(0, 4)}.`,
];

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

function paragraph(g) {
  const n = g.int(4, 7);
  const out = [];
  let last = -1;
  for (let i = 0; i < n; i++) {
    let k;
    do k = g.int(0, SENTENCES.length - 1); while (k === last);
    last = k;
    out.push(SENTENCES[k](g));
  }
  return out.join(" ");
}

function bulletList(g) {
  const n = g.int(3, 5);
  const items = [];
  for (let i = 0; i < n; i++) {
    items.push(g.pick([
      () => `- ${cap(g.pick(W.practice))}.`,
      () => `- ${cap(g.pick(W.metric))} went from ${g.int(20, 90)} to ${g.int(5, 60)} in the first ${g.int(2, 6)} weeks.`,
      () => `- ${cap(g.pick(W.thing))} now has a named owner on ${g.pick(W.team)}.`,
      () => `- We dropped ${g.pick(W.tool)} from ${g.pick(W.system)}.`,
      () => `- ${cap(g.pick(W.person))} signed off on the new flow.`,
    ])());
  }
  return items.join("\n");
}

function codeBlock(g) {
  const flag = g.pick(["dispatch_grid_v2", "portal_dark_theme", "returns_fast_path", "kiosk_offline_banner", "tracking_widget_compact", "rates_preview"]);
  return g.pick([
    () => "```yaml\nflags:\n  " + flag + ":\n    rollout_percent: " + g.int(5, 100) + "\n    owners: [" + g.pick(["web", "mobile", "platform", "data"]) + "]\n    expires: 20" + (25 + g.int(0, 1)) + "-" + String(g.int(1, 12)).padStart(2, "0") + "-01\n```",
    () => "```sh\nnpm run lint -- --max-warnings=" + g.int(0, 20) + "\nnpm test -- --shard=" + g.int(1, 4) + "/4\n```",
    () => "```json\n{\n  \"name\": \"" + flag.replace(/_/g, "-") + "\",\n  \"retries\": " + g.int(1, 5) + ",\n  \"timeout_ms\": " + g.int(2, 30) * 500 + "\n}\n```",
    () => "```ts\nexport function " + g.pick(["formatEta", "normaliseDepotCode", "parseScan", "isLateDelivery"]) + "(input: string): string {\n  return input.trim().slice(0, " + g.int(6, 40) + ");\n}\n```",
  ])();
}

function section(g, heading) {
  const parts = [`## ${heading}`];
  const paras = g.int(2, 4);
  for (let i = 0; i < paras; i++) {
    parts.push(paragraph(g));
    const roll = g.r();
    if (roll < 0.12) parts.push(bulletList(g));
    else if (roll < 0.2) parts.push(codeBlock(g));
  }
  return parts.join("\n\n");
}

function renderPost(post, index, targetBytes) {
  const g = makeRng(0x5eed0 + index * 7919);
  const front = `---\ntitle: "${post.title}"\ndate: ${post.date}\nauthor: ${post.author}\ntags: [${post.tags.join(", ")}]\n---`;
  const intro = paragraph(g);
  const headings = [...HEADINGS];
  const sections = [];
  let size = front.length + intro.length + post.title.length;
  while (size < targetBytes && headings.length) {
    const h = headings.splice(Math.floor(g.r() * headings.length), 1)[0];
    const s = section(g, h);
    sections.push(s);
    size += s.length + 2;
  }
  for (const fact of post.planted ?? []) {
    const at = 1 + Math.floor(g.r() * Math.max(1, sections.length - 1));
    sections.splice(at, 0, `## ${fact.heading}\n\n${fact.body}`);
  }
  return [front, `# ${post.title}`, intro, ...sections].join("\n\n") + "\n";
}

export function buildCorpus() {
  if (POSTS.length !== 27) throw new Error(`expected 27 posts, got ${POSTS.length}`);
  const g = makeRng(0xc0ffee);
  const weights = POSTS.map(() => 0.75 + g.r() * 0.5);
  const sum = weights.reduce((a, b) => a + b, 0);
  const header = `# ${BLOG}: post archive\n\nAll ${POSTS.length} posts, oldest first. Each post starts with YAML frontmatter.\n`;
  const posts = POSTS.map((p, i) => renderPost(p, i, Math.round((weights[i] / sum) * (TARGET_BYTES - header.length) * 0.93)));
  const corpus = [header, ...posts].join("\n");
  sanityCheck(corpus);
  return corpus;
}

function sanityCheck(corpus) {
  for (const f of FORBIDDEN) if (corpus.includes(f)) throw new Error(`corpus contains forbidden string ${f}`);
  const count = (re) => (corpus.match(re) ?? []).length;
  const expect = (re, n) => { const c = count(re); if (c !== n) throw new Error(`expected ${n} matches of ${re}, got ${c}`); };
  expect(/^tags: \[[^\]]*\bpostgres\b/gm, 3);
  expect(/On-call pages:/g, 4);
  expect(/\bTTL\b/g, 2);
  expect(/Halyard/g, 2);
  expect(/eu-north-2/g, 8);
  expect(/Graylark/g, 5);
}

export default async function build({ taskDir, force = false }) {
  const out = path.join(taskDir, "generated");
  const file = path.join(out, "corpus.md");
  if (existsSync(file) && !force) return;
  await mkdir(out, { recursive: true });
  await writeFile(file, buildCorpus());
}
