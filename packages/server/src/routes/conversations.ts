import { Router, type Request, type Response } from "express";
import type { Repository } from "../db/repository.js";
import type { WorktreeManager } from "../git/worktree-manager.js";
import type {
  CreateConversationRequest,
  CreateConversationResponse,
  ListConversationsResponse,
  GetConversationResponse,
} from "@evencode/shared";
import { logger } from "../utils/logger.js";

export function conversationsRouter(
  repo: Repository,
  worktreeManager: WorktreeManager
): Router {
  const router = Router();

  // POST /conversations -- create
  router.post("/", async (req: Request, res: Response) => {
    try {
      const body = req.body as CreateConversationRequest;
      const title = body.title ?? "New Session";

      // Create worktree
      const { worktreePath, branchName } =
        await worktreeManager.create(crypto.randomUUID().slice(0, 8));

      const conversation = repo.createConversation(title, worktreePath, branchName);

      logger.debug({ id: conversation.id, title }, "Conversation created");

      const response: CreateConversationResponse = { conversation };
      res.status(201).json(response);
    } catch (err) {
      const error = err as Error;
      logger.error({ err: error.message }, "Failed to create conversation");
      res.status(500).json({ error: error.message });
    }
  });

  // GET /conversations -- list active
  router.get("/", (_req: Request, res: Response) => {
    const conversations = repo.listConversations();
    const response: ListConversationsResponse = { conversations };
    res.json(response);
  });

  // GET /conversations/:id
  router.get("/:id", (req: Request, res: Response) => {
    const conversation = repo.getConversation(req.params.id as string);
    if (!conversation) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }
    const response: GetConversationResponse = { conversation };
    res.json(response);
  });

  // DELETE /conversations/:id -- archive + remove worktree
  router.delete("/:id", async (req: Request, res: Response) => {
    try {
      const conversation = repo.getConversation(req.params.id as string);
      if (!conversation) {
        res.status(404).json({ error: "Conversation not found" });
        return;
      }

      repo.updateConversationStatus(conversation.id, "archived");

      if (conversation.worktree_path) {
        try {
          await worktreeManager.remove(
            conversation.worktree_path,
            conversation.branch_name
          );
        } catch (err) {
          logger.warn({ err }, "Failed to remove worktree");
        }
      }

      res.json({ success: true });
    } catch (err) {
      const error = err as Error;
      res.status(500).json({ error: error.message });
    }
  });

  return router;
}
