import { Worker, type Job as BullJob } from "bullmq";
import type { Redis } from "ioredis";
import type { Repository } from "../db/repository.js";
import type { Transcriber } from "../audio/transcriber.js";
import { SessionManager } from "../claude/session-manager.js";
import {
  enqueueClaudeQuery,
  getQueue,
  type JobData,
  type TranscribeJobData,
  type ClaudeQueryJobData,
} from "./producer.js";
import { logger } from "../utils/logger.js";

const QUEUE_NAME = "glasses";

export function createWorker(
  connection: Redis,
  repo: Repository,
  transcriber: Transcriber,
  maxConcurrency: number
): Worker {
  const sessionManager = new SessionManager();

  const worker = new Worker<JobData>(
    QUEUE_NAME,
    async (job: BullJob<JobData>) => {
      const { data } = job;

      if (data.type === "transcribe") {
        await handleTranscribe(data, repo, transcriber, connection);
      } else if (data.type === "claude_query") {
        await handleClaudeQuery(data, repo, sessionManager);
      }
    },
    {
      connection,
      concurrency: maxConcurrency,
    }
  );

  worker.on("failed", (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, "Job failed");
  });

  worker.on("completed", (job) => {
    logger.info({ jobId: job.id }, "Job completed");
  });

  return worker;
}

async function handleTranscribe(
  data: TranscribeJobData,
  repo: Repository,
  transcriber: Transcriber,
  connection: Redis
): Promise<void> {
  const { jobId, conversationId, audioBase64 } = data;

  repo.updateJobStatus(jobId, "active", 1);

  const pcmBuffer = Buffer.from(audioBase64, "base64");
  const text = await transcriber.transcribe(pcmBuffer);

  if (!text) {
    repo.updateJobStatus(jobId, "completed", 1, "Empty transcription");
    return;
  }

  // Store the user message
  repo.addMessage(conversationId, "user", text);

  // Auto-title: summarize first message into a short title
  const conversation = repo.getConversation(conversationId);
  if (conversation && conversation.title === "New Conversation") {
    const title = text.length > 30 ? text.slice(0, 30).trim() + "..." : text;
    repo.updateConversationTitle(conversationId, title);
    logger.info({ conversationId, title }, "Auto-titled conversation");
  }

  // Update this job as completed
  repo.updateJobStatus(jobId, "completed", 1, text);

  // Chain: enqueue a claude_query job
  const claudeJob = repo.createJob(conversationId, "claude_query", { prompt: text }, 3);
  const queue = getQueue(connection);
  await enqueueClaudeQuery(queue, claudeJob.id, conversationId, text);
}

async function handleClaudeQuery(
  data: ClaudeQueryJobData,
  repo: Repository,
  sessionManager: SessionManager
): Promise<void> {
  const { jobId, conversationId, prompt } = data;

  repo.updateJobStatus(jobId, "active", 1);

  const conversation = repo.getConversation(conversationId);
  if (!conversation) {
    repo.updateJobStatus(jobId, "failed", 1, "Conversation not found");
    return;
  }

  const cwd = conversation.worktree_path ?? process.cwd();

  const result = await sessionManager.executeQuery({
    prompt,
    conversationId,
    sessionId: conversation.claude_session_id ?? undefined,
    cwd,
    onMessage: (msg) => {
      if (msg.role === "assistant" && msg.messageType === "text") {
        if (msg.question) {
          const { question } = msg;
          // Extract clean text (without the question XML)
          const cleanText = msg.content
            .replace(/<question\s+type="[^"]*">[\s\S]*?<\/question>/, "")
            .trim();

          // Store reasoning text first if present
          if (cleanText) {
            repo.addMessage(conversationId, "assistant", cleanText);
          }

          // Store question as a separate message with JSON content
          const questionContent = JSON.stringify({
            text: question.prompt,
            question: { type: question.type, prompt: question.prompt, options: question.options },
          });
          repo.addMessage(conversationId, "assistant", questionContent, "question");
        } else {
          repo.addMessage(conversationId, "assistant", msg.content);
        }
      }
    },
  });

  // Update session ID for resume
  if (result.sessionId) {
    repo.updateConversationSession(conversationId, result.sessionId);
  }

  repo.updateJobStatus(jobId, "completed", 1, "Query completed");
}
