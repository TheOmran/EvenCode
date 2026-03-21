import { z } from "zod";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

const baseDir = join(homedir(), ".evencode");

const configSchema = z.object({
  port: z.coerce.number().default(3456),
  host: z.string().default("0.0.0.0"),
  dbPath: z.string().default(join(baseDir, "data.db")),
  redisUrl: z.string().default("redis://127.0.0.1:6379"),
  repoPath: z.string().default(process.cwd()),
  worktreeBase: z.string().default(join(baseDir, "worktrees")),
  authToken: z
    .string()
    .default("")
    .transform((v) => (v === "" ? randomBytes(32).toString("hex") : v)),
  whisperModelName: z.string().default("base.en"),
  maxConcurrentJobs: z.coerce.number().default(2),
  audioTmpDir: z.string().default("/tmp/glasses-audio"),
  claudeModel: z.string().optional(),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(): Config {
  return configSchema.parse({
    port: process.env.PORT,
    host: process.env.HOST,
    dbPath: process.env.DB_PATH,
    redisUrl: process.env.REDIS_URL,
    repoPath: process.env.REPO_PATH,
    worktreeBase: process.env.WORKTREE_BASE,
    authToken: process.env.AUTH_TOKEN,
    whisperModelName: process.env.WHISPER_MODEL,
    maxConcurrentJobs: process.env.MAX_CONCURRENT_JOBS,
    audioTmpDir: process.env.AUDIO_TMP_DIR,
    claudeModel: process.env.CLAUDE_MODEL,
  });
}
