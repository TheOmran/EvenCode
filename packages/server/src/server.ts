import express from "express";
import cors from "cors";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import type { Queue } from "bullmq";
import type { Repository } from "./db/repository.js";
import type { WorktreeManager } from "./git/worktree-manager.js";
import { authMiddleware } from "./middleware/auth.js";
import { errorHandler } from "./middleware/error-handler.js";
import { conversationsRouter } from "./routes/conversations.js";
import { messagesRouter } from "./routes/messages.js";
import { jobsRouter } from "./routes/jobs.js";
import { systemRouter } from "./routes/system.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface ServerDeps {
  repo: Repository;
  queue: Queue;
  worktreeManager: WorktreeManager;
  authToken: string;
  tunnelUrlFn: () => string | null;
}

export function createApp(deps: ServerDeps): express.Express {
  const app = express();

  app.use(cors());

  const glassesAppDist = resolve(__dirname, "../../glasses-app/dist");
  const indexHtmlPath = resolve(glassesAppDist, "index.html");
  let indexHtml = "";
  if (existsSync(indexHtmlPath)) {
    indexHtml = readFileSync(indexHtmlPath, "utf-8");
  }

  // Inject auth token into the HTML so the glasses app can always find it
  function serveAppWithToken(_req: express.Request, res: express.Response): void {
    if (!indexHtml) {
      res.status(404).send("Glasses app not built");
      return;
    }
    const injected = indexHtml.replace(
      "<head>",
      `<head><script>window.__EVENCODE_TOKEN__="${deps.authToken}";</script>`
    );
    res.type("html").send(injected);
  }

  // Serve index.html at root with injected token
  app.get("/", serveAppWithToken);

  // Serve other static assets (JS, CSS, etc.) normally
  if (existsSync(glassesAppDist)) {
    app.use(express.static(glassesAppDist));
  }

  app.use(express.json({ limit: "5mb" }));

  // API routes (auth required)
  app.use("/api", authMiddleware(deps.authToken));
  app.use("/api/conversations", conversationsRouter(deps.repo, deps.worktreeManager));
  app.use("/api/conversations", messagesRouter(deps.repo, deps.queue));
  app.use("/api/jobs", jobsRouter(deps.repo, deps.queue));
  app.use("/api", systemRouter(deps.authToken, deps.tunnelUrlFn));

  // SPA fallback
  app.get("/{*splat}", serveAppWithToken);

  app.use(errorHandler);

  return app;
}
