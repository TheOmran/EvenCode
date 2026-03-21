import { Queue } from "bullmq";
import type { Redis } from "ioredis";
import { logger } from "../utils/logger.js";

const QUEUE_NAME = "glasses";

let queue: Queue | null = null;

export function getQueue(connection: Redis): Queue {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, { connection });
  }
  return queue;
}

export interface TranscribeJobData {
  type: "transcribe";
  jobId: string;
  conversationId: string;
  audioBase64: string;
}

export interface ClaudeQueryJobData {
  type: "claude_query";
  jobId: string;
  conversationId: string;
  prompt: string;
}

export type JobData = TranscribeJobData | ClaudeQueryJobData;

export async function enqueueTranscribe(
  q: Queue,
  jobId: string,
  conversationId: string,
  audioBase64: string
): Promise<void> {
  await q.add(
    "transcribe",
    {
      type: "transcribe",
      jobId,
      conversationId,
      audioBase64,
    } satisfies TranscribeJobData,
    {
      attempts: 2,
      backoff: { type: "fixed", delay: 1000 },
    }
  );
  logger.debug({ jobId, conversationId }, "Enqueued transcribe job");
}

export async function enqueueClaudeQuery(
  q: Queue,
  jobId: string,
  conversationId: string,
  prompt: string
): Promise<void> {
  await q.add(
    "claude_query",
    {
      type: "claude_query",
      jobId,
      conversationId,
      prompt,
    } satisfies ClaudeQueryJobData,
    {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    }
  );
  logger.debug({ jobId, conversationId }, "Enqueued claude_query job");
}

export async function closeQueue(): Promise<void> {
  if (queue) {
    await queue.close();
    queue = null;
  }
}
