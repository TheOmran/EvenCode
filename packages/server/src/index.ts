#!/usr/bin/env node

import dotenv from "dotenv";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, "../../../.env") });
import { networkInterfaces } from "node:os";
import { Command } from "commander";
import { loadConfig } from "./config.js";
import { initDatabase } from "./db/schema.js";
import { Repository } from "./db/repository.js";
import { getRedisConnection, closeRedisConnection } from "./queue/connection.js";
import { getQueue, closeQueue } from "./queue/producer.js";
import { createWorker } from "./queue/worker.js";
import { Transcriber } from "./audio/transcriber.js";
import { WorktreeManager } from "./git/worktree-manager.js";
import { CloudflareTunnel } from "./tunnel/cloudflare.js";
import { createApp } from "./server.js";
import { logger } from "./utils/logger.js";
import QRCode from "qrcode";
import type { Worker } from "bullmq";

const program = new Command();

program
  .name("glasses")
  .description("Even Realities G2 Glasses Orchestrator")
  .version("0.1.0");

program
  .command("start")
  .description("Start the glasses orchestrator server")
  .option("-w, --workspace <path>", "Override REPO_PATH")
  .option("--no-tunnel", "Skip Cloudflare tunnel")
  .action(async (opts: { workspace?: string; tunnel: boolean }) => {
    // Set workspace override before loading config
    if (opts.workspace) {
      process.env.REPO_PATH = opts.workspace;
    }

    const config = loadConfig();
    logger.info({ port: config.port, repo: config.repoPath }, "Starting server");

    // Init DB
    const db = initDatabase(config.dbPath);
    const repo = new Repository(db);

    // Redis + Queue
    const redis = getRedisConnection(config.redisUrl);
    const queue = getQueue(redis);

    // Transcriber
    const transcriber = new Transcriber(config.whisperModelName, config.audioTmpDir);

    // Worker
    const worker: Worker = createWorker(
      redis,
      repo,
      transcriber,
      config.maxConcurrentJobs
    );

    // Git worktree manager
    const worktreeManager = new WorktreeManager(config.repoPath, config.worktreeBase);

    // Prune orphaned worktrees from previous runs
    const activeConversations = repo.listConversations();
    const activeWorktreePaths = new Set(
      activeConversations
        .map((c) => c.worktree_path)
        .filter((p): p is string => p !== null)
    );
    await worktreeManager.pruneOrphans(activeWorktreePaths);

    // Tunnel
    const tunnel = new CloudflareTunnel();

    // Express
    const app = createApp({
      repo,
      queue,
      worktreeManager,
      authToken: config.authToken,
      tunnelUrlFn: () => tunnel.url ?? `http://${getLocalIP()}:${config.port}`,
    });

    const server = app.listen(config.port, config.host, () => {
      logger.info(
        { port: config.port, host: config.host },
        "Express server listening"
      );
    });

    // Get local network IP for dev
    const localUrl = `http://${getLocalIP()}:${config.port}`;

    // Start tunnel or use local IP
    if (opts.tunnel) {
      try {
        const tunnelUrl = await tunnel.start(config.port);
        const connectUrl = `${tunnelUrl}?token=${config.authToken}`;

        const qrText = await QRCode.toString(connectUrl, { type: "terminal", small: true });
        console.log("\n" + qrText);
        console.log(`Tunnel URL: ${tunnelUrl}`);
        console.log(`Auth token: ${config.authToken}\n`);
      } catch (err) {
        logger.warn({ err }, "Tunnel failed to start, continuing without it");
      }
    } else {
      const connectUrl = `${localUrl}?token=${config.authToken}`;

      const qrText = await QRCode.toString(connectUrl, { type: "terminal", small: true });
      console.log("\n" + qrText);
      console.log(`Local URL: ${localUrl}`);
      console.log(`Connect URL: ${connectUrl}`);
      console.log(`Auth token: ${config.authToken}\n`);
    }

    // Graceful shutdown
    const shutdown = async () => {
      logger.info("Shutting down...");
      tunnel.stop();
      server.close();
      await worker.close();
      await closeQueue();
      await closeRedisConnection();
      db.close();
      process.exit(0);
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  });

program
  .command("setup")
  .description("Check prerequisites and prepare environment")
  .action(async () => {
    console.log("Checking prerequisites...\n");

    // Check Node version
    const nodeVersion = process.versions.node;
    const major = parseInt(nodeVersion.split(".")[0], 10);
    console.log(
      `  Node.js: v${nodeVersion} ${major >= 20 ? "(ok)" : "(NEED >= 20)"}`
    );

    // Check Redis
    try {
      const redis = getRedisConnection("redis://127.0.0.1:6379");
      await redis.ping();
      console.log("  Redis: connected (ok)");
      await redis.quit();
    } catch {
      console.log("  Redis: NOT RUNNING (install and start redis)");
    }

    // Check cloudflared
    const { execFile } = await import("node:child_process");
    const { promisify } = await import("node:util");
    const execFileAsync = promisify(execFile);
    try {
      await execFileAsync("cloudflared", ["--version"]);
      console.log("  cloudflared: installed (ok)");
    } catch {
      console.log("  cloudflared: NOT FOUND (brew install cloudflared)");
    }

    // Generate token
    const { generateToken } = await import("./utils/token.js");
    const token = generateToken();
    console.log(`\n  Generated auth token: ${token}`);
    console.log("  Add to .env as AUTH_TOKEN=<token>\n");
  });

program
  .command("status")
  .description("Show server status")
  .action(() => {
    const config = loadConfig();
    const db = initDatabase(config.dbPath);
    const repo = new Repository(db);

    const conversations = repo.listConversations();
    console.log(`\nActive conversations: ${conversations.length}`);
    for (const conv of conversations) {
      console.log(`  - ${conv.id.slice(0, 8)}: ${conv.title}`);
    }
    console.log();
    db.close();
  });

function getLocalIP(): string {
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return "127.0.0.1";
}

program.parse();
