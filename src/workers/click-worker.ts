import { Worker } from "bullmq";
import { CLICK_QUEUE, type ClickJob } from "../queue/click-job.js";
import { createWorkerConnection } from "../queue/connection.js";
import { saveClick } from "../repositories/clicks.js";
import { logger } from "../logger.js";
const log = logger.child({ component: "click-worker" });
export function startClickWorker() {
  const connection = createWorkerConnection();

  const worker = new Worker<ClickJob>(
    CLICK_QUEUE,
    // The processor: called once per job. If it throws, BullMQ retries the job
    // (up to "attempts"), waiting longer each time (the "backoff").
    async (job) => {
      const { code, clickedAt, ip, userAgent, referer } = job.data;
      await saveClick({ code, clickedAt: new Date(clickedAt), ip, userAgent, referer });
    },
    { connection, concurrency: 5 }, // up to 5 jobs at the same time
  );

  worker.on("failed", (job, err) => {
    const tries = `${job?.attemptsMade}/${job?.opts.attempts}`;
    log.error({ err, job }, `[worker] job ${job?.id} failed (attempt ${tries})`);
  });
  worker.on("error", (err) => log.error({ err }, "worker error"));

  return {
    worker,
    // Waits for jobs that are running right now, then disconnects.
    async close() {
      await worker.close();
      connection.disconnect();
    },
  };
}