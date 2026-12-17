---
title: "Moving our CI build cache onto the runners"
date: 2026-03-12
author: Noor Castellanos
tags: [ci, build, caching]
description: "What happened when we swapped a remote build cache for local NVMe disks on our CI runners."
---

In today's fast-paced world of software delivery, every minute a developer waits on CI is a minute lost. In this post, I want to delve into how our team moved the build cache for our monorepo off a remote object store and onto local disks on our CI runners. Let's dive in!

## Where we started

Our monorepo has about 340 packages and roughly 1.2 million lines of TypeScript and Go. For three years we relied on a remote cache backed by an S3-compatible bucket, configured through [Turborepo's remote caching](https://turbo.build/repo/docs/core-concepts/remote-caching). It's worth noting that the setup was considered robust at the time: cache hits were around 71% and a typical pull request pipeline took 14 minutes.

However, as the team grew from 18 to 46 engineers, the cracks started to show. Downloading artifacts from the bucket took 3 to 5 minutes per job, and on busy days our egress bill crossed $2,300 a month. Moreover, cache uploads from parallel jobs raced each other, and we saw corrupted entries roughly twice a week.

## Measuring before changing

Before touching anything, we wanted numbers we could trust. We added timing spans to every pipeline step and exported them to our tracing backend using the [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/). This played a crucial role in convincing the team, because the data showed that 62% of the wall-clock time in a cached build was spent on network transfer, not on compilation.

```bash
# Collect per-step durations from the last 500 pipeline runs
ci-stats export --since 30d --limit 500 --format csv > steps.csv
awk -F, '{ sum[$2] += $3 } END { for (s in sum) print s, sum[s] }' steps.csv | sort -k2 -nr | head -n 10
```

Furthermore, the traces revealed that the slowest 10% of jobs were almost all on runners in a different region from the bucket.

## The new design

The idea was simple: give each runner a large local NVMe disk and keep the cache there. To leverage the disk fully, we pinned jobs for the same package group to the same pool of runners, so the cache stays warm. This approach allowed us to harness the power of data locality without changing a single build script.

| Setup | Median pipeline | p95 pipeline | Cache hit rate | Monthly cost |
|---|---|---|---|---|
| Remote bucket | 14m 10s | 31m 40s | 71% | $2,300 |
| Local NVMe, no pinning | 9m 05s | 22m 15s | 58% | $1,150 |
| Local NVMe + pinning | 6m 20s | 11m 50s | 88% | $1,150 |

The runner pools are defined in our infrastructure repo. Each pool gets a 1 TB disk mounted at `/cache`, and a nightly job evicts anything that hasn't been read in 7 days.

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

Routing is the part that required us to navigate the complexities of our CI provider's label matching. We ended up with a small script that maps changed paths to a pool label:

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

The results were a game-changer for us. After 6 weeks on the new setup:

- 🚀 Median pipeline time dropped from 14 minutes to just over 6 minutes.
- 💰 Our monthly cache cost fell by 50%, from $2,300 to $1,150.
- ✅ Corrupted cache entries went from about 2 per week to 0.

The rollout itself was seamless: we moved one package group per day over 9 working days, and nobody had to change how they write builds. It's worth noting that the cache hit rate actually dropped to 58% in the first week before pinning was in place, which is a testament to how much locality matters.

## What didn't go well

Not everything went smoothly. Runners are now stateful, which means replacing a runner costs us a cold cache. We lost roughly 40 minutes of build time each time a pool was recycled during the 2 incidents in April. We also had to build a robust eviction job, because the first version filled a disk to 100% and failed every job on that runner for an hour.

In the realm of CI, there is no free lunch. Local disks trade a network problem for a capacity-planning problem. At the end of the day, though, capacity planning is something our platform team already knows how to do, and it is much cheaper than egress.

If you want to try something similar, the [GitHub Actions documentation on self-hosted runners](https://docs.github.com/en/actions/hosting-your-own-runners) and the [Buildkite agent docs](https://buildkite.com/docs/agent/v3) both cover labels and routing well. We also leaned on this [write-up about cache eviction policies](https://example.com/blog/cache-eviction) when designing the nightly cleanup.

## What's next

The CI landscape is ever-evolving, and we expect to revisit this in a year. Next quarter we plan to leverage the same pools for our Docker layer cache and to unlock the full potential of the 1 TB disks, which currently sit at about 35% usage. We are also testing cutting-edge compression for large artifacts, which looks like another game-changer in early tests.

In conclusion, moving the cache next to the compute cut our median pipeline time by more than half and halved the bill. If your CI spends more time downloading than compiling, I'd encourage you to delve into your own traces and see where the minutes go.
