// Post manifest, planted multi-hop facts and ground-truth answers for the
// synthetic long-context corpus. Shared by build.mjs and grader/grade.mjs.

export const BLOG = "Kestrel Freight Engineering";

// Questions are in prompt.md (q1..q6); q6 is the not-in-corpus trap.
export const ANSWERS = {
  q1: "2025-05",
  q2: "Brinecron",
  q3: 114,
  q4: "Imogen Varga",
  q5: 5,
  q6: null,
};

// Strings that must never appear in the corpus (hallucination trap).
export const FORBIDDEN = ["Stormglass"];

const RELIABILITY = (month, pages, alerts, incidents, ack, note) => [
  {
    heading: "By the numbers",
    body: `Here is how ${month} looked from the on-call rotation's point of view:

- Alerts fired: ${alerts}
- On-call pages: ${pages}
- Incidents declared: ${incidents}
- Median time to acknowledge: ${ack} minutes

${note}`,
  },
];

export const POSTS = [
  { date: "2024-09-03", author: "Ravi Lindqvist", tags: ["process", "writing"], title: "Why we write design notes before tickets" },
  {
    date: "2024-09-17", author: "Ravi Lindqvist", tags: ["mobile", "sync"], title: "Untangling the courier app's offline mode",
    planted: [{ heading: "Where the data actually lives", body: "The courier app keeps a local queue of scans and signatures, but the source of truth for every delivery attempt is a pair of tables in our main Postgres database. When the app reconnects it replays the queue against those tables in order, and the server decides which writes win. Most of the bugs we chased this summer came from the app and the server disagreeing about that order, not from the database itself." }],
  },
  {
    date: "2024-10-08", author: "Imogen Varga", tags: ["postgres", "performance"], title: "Vacuum, bloat and the shipments table",
    planted: [{ heading: "The shipments table", body: "The shipments table takes roughly forty thousand updates an hour during the evening sort, almost all of them status changes. Autovacuum was configured with the defaults we inherited years ago, so dead tuples piled up faster than it could clear them, and the table ended up more than twice its live size. Tuning the per-table vacuum thresholds and moving the noisy status column into its own narrow table brought it back down within a week." }],
  },
  { date: "2024-10-22", author: "Dara Mensah", tags: ["feature-flags", "frontend"], title: "A field guide to our feature flags" },
  {
    date: "2024-11-05", author: "Tomasz Okafor", tags: ["infrastructure", "jobs"], title: "Goodbye Graylark, hello Tidewell",
    planted: [{ heading: "Why we switched schedulers", body: "Graylark had run our recurring jobs since the very first depot went live, but it kept all of its state on a single host and had no real story for retries. This month we finished replacing Graylark with Tidewell as our job scheduler. Every nightly export, invoice batch and cleanup task now runs on Tidewell, and the old Graylark host has been switched off." }],
  },
  { date: "2024-11-19", author: "Lucia Ferreira", tags: ["hardware", "reliability"], title: "Making the label printer bridge boring" },
  { date: "2024-12-03", author: "Dara Mensah", tags: ["api", "typescript"], title: "Typed API clients without the ceremony" },
  {
    date: "2025-01-07", author: "Priya Haldane", tags: ["reliability", "on-call"], title: "Reliability report: December 2024",
    planted: RELIABILITY("December 2024", 52, 356, 5, 4, "December is always loud because of the holiday peak, and most of the noise came from the depot check-in kiosks losing their network during the cold snap."),
  },
  {
    date: "2025-01-21", author: "Tomasz Okafor", tags: ["postgres", "data"], title: "Partitioning tracking events by week",
    planted: [{ heading: "Why weekly partitions", body: "Tracking events are written once and read mostly within the first ten days, so we split the events table into weekly partitions and detach anything older than thirteen weeks into cold storage. Queries for a single parcel now touch one or two partitions instead of scanning an index over the whole history." }],
  },
  {
    date: "2025-02-04", author: "Priya Haldane", tags: ["reliability", "on-call"], title: "Reliability report: January 2025",
    planted: RELIABILITY("January 2025", 47, 312, 4, 3, "The single biggest source of noise was a flapping disk alert on one of the reporting replicas, which we fixed in the second week."),
  },
  {
    date: "2025-02-18", author: "Tomasz Okafor", tags: ["infrastructure", "jobs"], title: "We looked at Brinecron (and stayed put)",
    planted: [{ heading: "The evaluation", body: "Brinecron came up in a planning meeting as a possible successor to Tidewell, so we spent two weeks running a shadow copy of our nightly jobs on it. It handled everything we threw at it, but the migration cost was hard to justify while Tidewell was still behaving. For now we are staying on Tidewell and will revisit the decision later in the year." }],
  },
  {
    date: "2025-03-04", author: "Priya Haldane", tags: ["reliability", "on-call"], title: "Reliability report: February 2025",
    planted: RELIABILITY("February 2025", 38, 271, 3, 3, "A short month helped, but most of the drop came from deleting alerts that nobody had acted on in a year."),
  },
  { date: "2025-03-18", author: "Lucia Ferreira", tags: ["frontend", "design"], title: "Small screens, big tables: the dispatch grid" },
  {
    date: "2025-04-01", author: "Priya Haldane", tags: ["reliability", "on-call"], title: "Reliability report: March 2025",
    planted: RELIABILITY("March 2025", 29, 244, 2, 2, "This is the quietest month since we started publishing these reports, and the first one where nobody was woken up twice in the same week."),
  },
  {
    date: "2025-04-15", author: "Ravi Lindqvist", tags: ["infrastructure", "cloud"], title: "Moving seven services to eu-north-2",
    planted: [{ heading: "What moved", body: "Over three weekends this month we moved seven services from eu-west-1 to eu-north-2: catalogue-api, ledger-sync, quote-api, notify-hub, auth-gateway, search-indexer and invoice-render. The report-builder service was on the original list but stayed in eu-west-1 because it depends on a reporting replica we were not ready to move. Each service was cut over behind a weighted DNS record so we could shift traffic back quickly if something went wrong." }],
  },
  { date: "2025-04-29", author: "Ravi Lindqvist", tags: ["writing", "docs"], title: "Docs that answer the second question" },
  { date: "2025-05-13", author: "Priya Haldane", tags: ["observability"], title: "What a week of tracing taught us" },
  { date: "2025-05-27", author: "Dara Mensah", tags: ["process"], title: "Code review norms, revisited" },
  {
    date: "2025-06-03", author: "Imogen Varga", tags: ["performance", "caching"], title: "Taming the edge cache for the catalogue API",
    planted: [{ heading: "The TTL change", body: "The catalogue API answers the same few thousand product lookups all day, yet the edge cache in front of it only held responses for 90 seconds, so the origin kept doing work it had already done. We raised the edge-cache TTL for the catalogue API from 90 seconds to 540 seconds and added purge-on-publish so price edits still show up immediately. The change itself was small and went out with the Halyard release train rather than as a standalone deploy, which is why it took a few weeks between the pull request and production." }],
  },
  {
    date: "2025-06-17", author: "Tomasz Okafor", tags: ["infrastructure", "jobs"], title: "Replacing Tidewell with Brinecron",
    planted: [{ heading: "Why we finally moved", body: "In February we decided to stay on Tidewell. That changed when Tidewell's maintainers announced the end of support for the version we run. This month we completed the switch: Brinecron has replaced Tidewell as our job scheduler for every recurring job, and the Tidewell cluster was drained and shut down on the last Friday of the month. The shadow runs from our earlier evaluation meant most job definitions carried over unchanged." }],
  },
  {
    date: "2025-07-01", author: "Dara Mensah", tags: ["releases"], title: "Release train notes: first half of 2025",
    planted: [{ heading: "Ship dates", body: `For anyone trying to work out when something reached production, these are the release trains from the first half of the year and the dates they shipped:

- Fernbrook shipped on 26 February 2025.
- Gannet shipped on 2 April 2025.
- Halyard shipped on 14 May 2025.
- Ironwake shipped on 25 June 2025.

Each train carries whatever was merged and approved by its cut-off, so the merge date of a change and its ship date can be several weeks apart.` }],
  },
  { date: "2025-07-15", author: "Lucia Ferreira", tags: ["frontend", "accessibility"], title: "Accessibility fixes we should have made sooner" },
  { date: "2025-07-29", author: "Priya Haldane", tags: ["on-call", "process"], title: "On-call handbook, second edition" },
  {
    date: "2025-08-05", author: "Lucia Ferreira", tags: ["postgres", "performance"], title: "Index-only scans for the manifest search",
    planted: [{ heading: "Covering the manifest query", body: "The manifest search screen filters by depot, date and status and then shows only five columns. Adding a covering index that includes those five columns let the planner use index-only scans for almost every search, and the slowest searches dropped from several seconds to well under one." }],
  },
  {
    date: "2025-08-19", author: "Ravi Lindqvist", tags: ["infrastructure", "cloud", "retrospective"], title: "eu-north-2, four months later",
    planted: [
      { heading: "What went back", body: "Not everything from the April move stayed. Both ledger-sync and quote-api were moved back to eu-west-1 in June, because their latency to the payment provider was noticeably worse from eu-north-2 and no amount of connection pooling closed the gap. Every other service from the April migration is still running in eu-north-2." },
      { heading: "New arrivals", body: "The region has also picked up a newcomer: label-bridge, which did not exist in April, was deployed straight into eu-north-2 in July." },
    ],
  },
  { date: "2025-09-02", author: "Imogen Varga", tags: ["performance", "testing"], title: "Load testing the quote flow" },
  {
    date: "2025-09-16", author: "Dara Mensah", tags: ["process", "retrospective"], title: "Things we stopped doing in 2025",
    planted: [{ heading: "Hand-written cron entries", body: "We no longer keep hand-written cron entries on individual hosts. Every recurring job lives in the scheduler's repository, goes through review like any other change, and has an owner listed next to it." }],
  },
];
