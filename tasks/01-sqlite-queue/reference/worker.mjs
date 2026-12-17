export function createWorker({ queue, handlers, concurrency = 4, pollIntervalMs = 500, workerId = `worker-${process.pid}`, onError }) {
  let timer = null;
  let current = null;

  async function runJob(job) {
    try {
      const handler = handlers[job.type];
      if (typeof handler !== "function") throw new Error(`no handler for job type "${job.type}"`);
      await handler(job.payload, job);
    } catch (err) {
      onError?.(err, job);
      await queue.fail(job, err);
      return false;
    }
    return queue.complete(job);
  }

  async function drain() {
    let completed = 0;
    let failed = 0;
    async function lane() {
      for (;;) {
        const job = await queue.claim(workerId);
        if (!job) return;
        if (await runJob(job)) completed++;
        else failed++;
      }
    }
    const lanes = Math.max(1, Math.floor(concurrency) || 1);
    await Promise.all(Array.from({ length: lanes }, lane));
    return { completed, failed };
  }

  function tick() {
    if (current) return;
    current = drain()
      .catch((err) => onError?.(err, null))
      .finally(() => { current = null; });
  }

  return {
    drain,
    start() {
      if (timer) return;
      timer = setInterval(tick, pollIntervalMs);
      tick();
    },
    async stop() {
      clearInterval(timer);
      timer = null;
      await current;
    },
  };
}
