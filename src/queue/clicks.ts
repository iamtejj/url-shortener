import { Queue } from "bullmq";
import { queueConnection } from "./connection.js";
import { CLICK_QUEUE, type ClickJob } from "./click-job.js";
import { logger } from "../logger.js";
const log = logger.child({ component: "click-queue" });
export const clickQueue = new Queue<ClickJob>(CLICK_QUEUE, {
  connection: queueConnection,
  defaultJobOptions: {
    attempts: 5, // try up to 5 times in total
    backoff: { type: "exponential", delay: 1000 }, // wait 1s, 2s, 4s, 8s between tries
    removeOnComplete: 100, // keep only the last 100 finished jobs
    removeOnFail: 1000, // keep failed jobs (our "dead letter" list) for inspection
  },
});
clickQueue.on("error", (err) => log.error({ err }, "queue error"));

// Never throws: losing one click is better than breaking a redirect.
export async function enqueueClick(click: ClickJob): Promise<void> {
  try {
    await clickQueue.add("click", click);
  } catch (err) {
    log.error({ err }, "could not enqueue click");
  }
}