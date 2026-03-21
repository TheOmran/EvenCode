import { Router, type Request, type Response } from "express";
import type { Queue } from "bullmq";
import type { Repository } from "../db/repository.js";
import { enqueueClaudeQuery, enqueueTranscribe } from "../queue/producer.js";
import type { GetJobResponse } from "@evencode/shared";

export function jobsRouter(repo: Repository, queue: Queue): Router {
  const router = Router();

  // GET /jobs/:id
  router.get("/:id", (req: Request, res: Response) => {
    const job = repo.getJob(req.params.id as string);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }
    const response: GetJobResponse = { job };
    res.json(response);
  });

  // POST /jobs/:id/retry
  router.post("/:id/retry", async (req: Request, res: Response) => {
    try {
      const job = repo.getJob(req.params.id as string);
      if (!job) {
        res.status(404).json({ error: "Job not found" });
        return;
      }

      if (job.status !== "failed") {
        res.status(400).json({ error: "Only failed jobs can be retried" });
        return;
      }

      // Reset status
      repo.updateJobStatus(job.id, "pending", 0, null);

      const payload = JSON.parse(job.payload) as Record<string, unknown>;

      if (job.job_type === "claude_query") {
        await enqueueClaudeQuery(
          queue,
          job.id,
          job.conversation_id,
          payload.prompt as string
        );
      } else if (job.job_type === "transcribe") {
        await enqueueTranscribe(
          queue,
          job.id,
          job.conversation_id,
          payload.audioBase64 as string
        );
      }

      const updated = repo.getJob(job.id);
      res.json({ job: updated });
    } catch (err) {
      const error = err as Error;
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
