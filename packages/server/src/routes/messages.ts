import { Router, type Request, type Response } from "express";
import type { Queue } from "bullmq";
import type { Repository } from "../db/repository.js";
import {
  enqueueClaudeQuery,
  enqueueTranscribe,
} from "../queue/producer.js";
import type {
  SendTextMessageRequest,
  SendAudioMessageRequest,
  GetMessagesResponse,
} from "@evencode/shared";
import { logger } from "../utils/logger.js";

export function messagesRouter(repo: Repository, queue: Queue): Router {
  const router = Router();

  // GET /conversations/:id/messages?since=
  router.get("/:id/messages", (req: Request, res: Response) => {
    const conversation = repo.getConversation(req.params.id as string);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    const since = req.query.since as string | undefined;
    const messages = repo.getMessages(conversation.id, since);
    const response: GetMessagesResponse = { messages, title: conversation.title };
    res.json(response);
  });

  // POST /conversations/:id/messages -- send text
  router.post("/:id/messages", async (req: Request, res: Response) => {
    try {
      const conversation = repo.getConversation(req.params.id as string);
      if (!conversation) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      const body = req.body as SendTextMessageRequest;
      if (!body.content?.trim()) {
        res.status(400).json({ error: "Content is required" });
        return;
      }

      // Store user message
      const message = repo.addMessage(conversation.id, "user", body.content);

      // Create and enqueue job
      const job = repo.createJob(
        conversation.id,
        "claude_query",
        { prompt: body.content },
        3
      );
      await enqueueClaudeQuery(queue, job.id, conversation.id, body.content);

      res.status(201).json({ message, job });
    } catch (err) {
      const error = err as Error;
      logger.error({ err: error.message }, "Failed to send message");
      res.status(500).json({ error: error.message });
    }
  });

  // POST /conversations/:id/audio -- send audio (base64 PCM)
  router.post("/:id/audio", async (req: Request, res: Response) => {
    try {
      const conversation = repo.getConversation(req.params.id as string);
      if (!conversation) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      const body = req.body as SendAudioMessageRequest;
      if (!body.audio) {
        res.status(400).json({ error: "Audio data is required" });
        return;
      }

      // Create and enqueue transcription job
      const job = repo.createJob(
        conversation.id,
        "transcribe",
        { audioBase64: body.audio },
        2
      );
      await enqueueTranscribe(queue, job.id, conversation.id, body.audio);

      res.status(202).json({ job });
    } catch (err) {
      const error = err as Error;
      logger.error({ err: error.message }, "Failed to process audio");
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
