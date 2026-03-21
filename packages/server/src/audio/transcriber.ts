import { writeFileSync, unlinkSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { v4 as uuid } from "uuid";
import { encodeWav } from "./wav-encoder.js";
import { logger } from "../utils/logger.js";

const execFileAsync = promisify(execFile);

function getWhisperCppDir(): string {
  const whisperNodePath = import.meta.resolve("whisper-node");
  const whisperNodeDir = dirname(fileURLToPath(whisperNodePath));
  return join(whisperNodeDir, "..", "lib", "whisper.cpp");
}

function getAbsoluteModelPath(modelName: string): string {
  return join(getWhisperCppDir(), "models", `ggml-${modelName}.bin`);
}

export class Transcriber {
  private absoluteModelPath: string;
  private whisperMainPath: string;

  constructor(
    private modelName: string,
    private tmpDir: string
  ) {
    mkdirSync(tmpDir, { recursive: true });
    this.absoluteModelPath = getAbsoluteModelPath(modelName);
    this.whisperMainPath = join(getWhisperCppDir(), "main");
  }

  async transcribe(pcmBuffer: Buffer): Promise<string> {
    if (!existsSync(this.absoluteModelPath)) {
      throw new Error(
        `Whisper model '${this.modelName}' not found at ${this.absoluteModelPath}. Run 'evencode setup' to download it.`
      );
    }

    const wavBuffer = encodeWav(pcmBuffer);
    const tmpPath = join(this.tmpDir, `${uuid()}.wav`);

    try {
      writeFileSync(tmpPath, wavBuffer);

      // Call whisper.cpp main binary directly, bypassing whisper-node's buggy parser
      const { stdout } = await execFileAsync(this.whisperMainPath, [
        "-m", this.absoluteModelPath,
        "-f", tmpPath,
        "-l", "en",
        "--no-timestamps",
      ], {
        cwd: getWhisperCppDir(),
        timeout: 30000,
      });

      // --no-timestamps outputs plain text, one line per segment
      const text = stdout
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join(" ")
        .trim();

      logger.debug({ textLength: text.length }, "Transcription complete");
      return text;
    } finally {
      try {
        unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
