import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  dts: false,
  noExternal: ["@evencode/shared"],
  external: [
    "better-sqlite3",
    "bullmq",
    "ioredis",
    "whisper-node",
    "express",
    "cors",
    "commander",
    "dotenv",
    "pino",
    "qrcode",
    "simple-git",
    "uuid",
    "zod",
    "@anthropic-ai/claude-code",
  ],
  banner: { js: "#!/usr/bin/env node" },
});
