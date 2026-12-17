---
title: "Moving our CI build cache onto the runners"
date: 2026-03-12
author: Noor Castellanos
tags: [ci, build, caching]
description: "What happened when we swapped a remote build cache for local NVMe disks on our CI runners."
---

Every minute a developer waits on CI is a minute they aren't shipping. This post is about how we moved the build cache for our monorepo off a remote object store and onto local disks on our CI runners, and what that bought us.

## Where we started

Our monorepo has about 340 packages and roughly 1.2 million lines of TypeScript and Go. For three years we used a remote cache backed by an S3-compatible bucket, configured through [Turborepo's remote caching](https://turbo.build/repo/docs/core-concepts/remote-caching). At the time we thought it worked well: cache hits were around 71% and a typical pull request pipeline took 14 minutes.

Then the team grew from 18 to 46 engineers and the cracks showed. Downloading artifacts from the bucket took 3 to 5 minutes per job, and on busy days our egress bill crossed $2,300 a month. Cache uploads from parallel jobs also raced each other, and we saw corrupted entries roughly twice a week.

## Measuring before changing

I didn't want to change anything until we had numbers we could trust. We added timing spans to every pipeline step and exported them to our tracing backend with the [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/). That data is what convinced the team: 62% of the wall-clock time in a cached build went to network transfer, not compilation.

```bash
# Collect per-step durations from the last 500 pipeline runs
ci-stats export --since 30d --limit 500 --format csv > steps.csv
awk -F, '{ sum[$2] += $3 } END { for (s in sum) print s, sum[s] }' steps.csv | sort -k2 -nr | head -n 10
```

The traces also showed that the slowest 10% of jobs ran almost entirely on runners in a different region from the bucket.

## The new design

The idea was simple. Give each runner a large local NVMe disk and keep the cache there. To get the most out of the disk, we pinned jobs for the same package group to the same pool of runners so the cache stays warm. That gave us data locality without changing a single build script.

| Setup | Median pipeline | p95 pipeline | Cache hit rate | Monthly cost |
|---|---|---|---|---|
| Remote bucket | 14m 10s | 31m 40s | 71% | $2,300 |
| Local NVMe, no pinning | 9m 05s | 22m 15s | 58% | $1,150 |
| Local NVMe + pinning | 6m 20s | 11m 50s | 88% | $1,150 |

The runner pools live in our infrastructure repo. Each pool gets a 1 TB disk mounted at `/cache`, and a nightly job evicts anything that hasn't been read in 7 days.

```yaml
runner_pools:
  - name: web-packages
    instance_type: c7gd.4xlarge
    cache_volume:
      mount: /cache
      size_gb: 1000
    labels: [web, node]
  - name: services
    instance_type: c7gd.8xlarge
    cache_volume:
      mount: /cache
      size_gb: 1000
    labels: [go, services]
```

Routing was the fiddly part, because our CI provider's label matching has some odd rules. We ended up with a small script that maps changed paths to a pool label:

```js
// route.mjs: pick a runner pool from the list of changed files
const pools = { "apps/web/": "web", "packages/ui/": "web", "services/": "go" };
export function pickPool(changedFiles) {
  const hits = new Map();
  for (const file of changedFiles) {
    for (const [prefix, label] of Object.entries(pools)) {
      if (file.startsWith(prefix)) hits.set(label, (hits.get(label) ?? 0) + 1);
    }
  }
  return [...hits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "web";
}
```

## Results

After 6 weeks on the new setup:

- Median pipeline time dropped from 14 minutes to just over 6 minutes.
- Our monthly cache cost fell by 50%, from $2,300 to $1,150.
- Corrupted cache entries went from about 2 per week to 0.

The rollout was uneventful. We moved one package group per day over 9 working days, and nobody had to change how they write builds. The cache hit rate did drop to 58% in the first week, before pinning was in place, which shows how much locality matters.

## What didn't go well

Not everything went smoothly. Runners are now stateful, so replacing a runner costs us a cold cache. We lost roughly 40 minutes of build time each time a pool was recycled during the 2 incidents in April. We also had to rewrite the eviction job, because the first version filled a disk to 100% and failed every job on that runner for an hour.

There is no free lunch in CI. Local disks trade a network problem for a capacity-planning problem. But our platform team already knows how to plan capacity, and it costs far less than egress.

If you want to try something similar, the [GitHub Actions documentation on self-hosted runners](https://docs.github.com/en/actions/hosting-your-own-runners) and the [Buildkite agent docs](https://buildkite.com/docs/agent/v3) both cover labels and routing well. I also leaned on this [write-up about cache eviction policies](https://example.com/blog/cache-eviction) when designing the nightly cleanup.

## What's next

CI tooling keeps changing, and I expect we'll revisit this in a year. Next quarter we plan to use the same pools for our Docker layer cache and to make better use of the 1 TB disks, which currently sit at about 35% usage. We're also testing newer compression for large artifacts, and early results look promising.

Moving the cache next to the compute cut our median pipeline time by more than half and halved the bill. If your CI spends more time downloading than compiling, look at your own traces and see where the minutes go.
