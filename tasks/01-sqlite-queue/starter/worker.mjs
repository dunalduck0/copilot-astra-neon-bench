export function createWorker({ queue, handlers, concurrency = 4, pollIntervalMs = 500, workerId = `worker-${process.pid}` }) {
  let timer = null;

  async function drain() {
    let completed = 0;
    const failed = 0;
    for (;;) {
      const batch = [];
      for (let i = 0; i < concurrency; i++) {
        const job = await queue.claim(workerId);
        if (!job) break;
        batch.push(job);
      }
      if (batch.length === 0) break;
      for (const job of batch) {
        const handler = handlers[job.type];
        await handler(job.payload, job);
        await queue.complete(job);
        completed++;
      }
    }
    return { completed, failed };
  }

  return {
    drain,
    start() {
      if (timer) return;
      timer = setInterval(() => drain(), pollIntervalMs);
    },
    async stop() {
      clearInterval(timer);
      timer = null;
    },
  };
}
