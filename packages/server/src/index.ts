import dotenv from "dotenv";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: resolve(process.cwd(), ".env"), quiet: true });
import { networkInterfaces } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createInterface } from "node:readline";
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

const execFileAsync = promisify(execFile);

const program = new Command();

program
  .name("evencode")
  .description("EvenCode - AI coding assistant for smart glasses")
  .version("0.1.0");

async function isCloudflaredInstalled(): Promise<boolean> {
  try {
    await execFileAsync("cloudflared", ["--version"]);
    return true;
  } catch {
    return false;
  }
}

async function askUser(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.toLowerCase() !== "n");
    });
  });
}

function getWhisperPaths(modelName: string) {
  const whisperNodePath = import.meta.resolve("whisper-node");
  const whisperNodeDir = dirname(fileURLToPath(whisperNodePath));
  const whisperCppDir = join(whisperNodeDir, "..", "lib", "whisper.cpp");
  const whisperModelDir = join(whisperCppDir, "models");
  const whisperModelPath = join(whisperModelDir, `ggml-${modelName}.bin`);
  return { whisperCppDir, whisperModelDir, whisperModelPath };
}

program
  .command("start")
  .description("Start the EvenCode server")
  .option("-w, --workspace <path>", "Override working directory")
  .option("-m, --model <model>", "Claude model to use (e.g. claude-sonnet-4-6, claude-opus-4-6, claude-haiku-4-5-20251001)")
  .action(async (opts: { workspace?: string; model?: string }) => {
    // Set workspace override before loading config
    if (opts.workspace) {
      process.env.REPO_PATH = opts.workspace;
    }
    if (opts.model) {
      process.env.CLAUDE_MODEL = opts.model;
    }

    const config = loadConfig();
    console.log(`Starting EvenCode on port ${config.port}`);
    console.log(`Workspace: ${config.repoPath}`);
    if (config.claudeModel) {
      console.log(`Claude model: ${config.claudeModel}`);
    }

    // Verify workspace is a git repo
    const { existsSync } = await import("node:fs");
    const gitDir = resolve(config.repoPath, ".git");
    if (!existsSync(gitDir)) {
      console.error(`Error: ${config.repoPath} is not a git repository`);
      process.exit(1);
    }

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
      config.maxConcurrentJobs,
      config.claudeModel
    );

    // Git worktree manager
    const worktreeManager = new WorktreeManager(config.repoPath, config.worktreeBase);

    // Prune orphaned worktrees from previous runs
    try {
      const activeConversations = repo.listConversations();
      const activeWorktreePaths = new Set(
        activeConversations
          .map((c) => c.worktree_path)
          .filter((p): p is string => p !== null)
      );
      await worktreeManager.pruneOrphans(activeWorktreePaths);
    } catch (err) {
      logger.warn({ err }, "Failed to prune worktrees, continuing");
    }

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
      logger.debug(
        { port: config.port, host: config.host },
        "EvenCode server listening"
      );
    });

    // Get local network IP
    const localUrl = `http://${getLocalIP()}:${config.port}`;

    // Auto-detect cloudflared and prompt
    const hasCloudflared = await isCloudflaredInstalled();
    let useTunnel = false;

    if (hasCloudflared) {
      useTunnel = await askUser("Cloudflare tunnel available. Use tunnel for public URL? (Y/n) ");
    }

    if (useTunnel) {
      try {
        const tunnelUrl = await tunnel.start(config.port);
        const connectUrl = `${tunnelUrl}?token=${config.authToken}`;

        const qrText = await QRCode.toString(connectUrl, { type: "terminal", small: true });
        console.log("\n" + qrText);
        console.log(`Tunnel URL: ${tunnelUrl}`);
        console.log(`Auth token: ${config.authToken}\n`);
      } catch (err) {
        logger.warn({ err }, "Tunnel failed to start, falling back to local URL");
        const connectUrl = `${localUrl}?token=${config.authToken}`;
        const qrText = await QRCode.toString(connectUrl, { type: "terminal", small: true });
        console.log("\n" + qrText);
        console.log(`Local URL: ${localUrl}`);
        console.log(`Auth token: ${config.authToken}\n`);
      }
    } else {
      const connectUrl = `${localUrl}?token=${config.authToken}`;
      const qrText = await QRCode.toString(connectUrl, { type: "terminal", small: true });
      console.log("\n" + qrText);
      console.log(`Local URL: ${localUrl}`);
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

    // Check Redis (use a standalone connection to avoid logger noise)
    try {
      const { Redis } = await import("ioredis");
      const testRedis = new Redis("redis://127.0.0.1:6379", {
        lazyConnect: true,
        connectTimeout: 3000,
      });
      await testRedis.connect();
      await testRedis.ping();
      console.log("  Redis: connected (ok)");
      await testRedis.quit();
    } catch {
      console.log("  Redis: NOT RUNNING (install and start redis)");
    }

    // Check cloudflared
    if (await isCloudflaredInstalled()) {
      console.log("  cloudflared: installed (ok)");
    } else {
      console.log("  cloudflared: NOT FOUND (optional - brew install cloudflared)");
    }

    // Check/download whisper model
    const config = loadConfig();
    const { whisperModelDir, whisperModelPath } = getWhisperPaths(config.whisperModelName);
    try {
      const { existsSync, statSync, unlinkSync } = await import("node:fs");
      // Remove corrupt/empty model files
      if (existsSync(whisperModelPath)) {
        const size = statSync(whisperModelPath).size;
        if (size === 0) {
          unlinkSync(whisperModelPath);
        }
      }
      if (existsSync(whisperModelPath)) {
        console.log(`  Whisper model (${config.whisperModelName}): installed (ok)`);
      } else {
        const modelUrl = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${config.whisperModelName}.bin`;
        console.log(`  Whisper model (${config.whisperModelName}): downloading...`);
        await execFileAsync("curl", [
          "-L", "--progress-bar",
          "-o", whisperModelPath,
          modelUrl,
        ], { timeout: 300000 });
        // Verify download
        const downloadedSize = statSync(whisperModelPath).size;
        if (downloadedSize < 1000) {
          unlinkSync(whisperModelPath);
          throw new Error("Downloaded file too small, likely failed");
        }
        console.log(`  Whisper model (${config.whisperModelName}): downloaded (ok)`);
      }
    } catch (err) {
      console.log(`  Whisper model: FAILED to download. Manually run:
    curl -L -o ${whisperModelPath} https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${config.whisperModelName}.bin`);
    }

    console.log();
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
