import { writeFileSync, unlinkSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { v4 as uuid } from "uuid";
import { encodeWav } from "./wav-encoder.js";
import { logger } from "../utils/logger.js";

type WhisperFn = (
  path: string,
  options: Record<string, unknown>
) => Promise<Array<{ speech: string }>>;

let whisper: WhisperFn | undefined;

async function loadWhisper(): Promise<WhisperFn> {
  if (!whisper) {
    const mod = await import("whisper-node") as Record<string, unknown>;
    whisper = ((mod as Record<string, unknown>).whisper ?? mod.default) as WhisperFn;
  }
  return whisper;
}

export class Transcriber {
  constructor(
    private modelName: string,
    private tmpDir: string
  ) {
    mkdirSync(tmpDir, { recursive: true });
  }

  async transcribe(pcmBuffer: Buffer): Promise<string> {
    const wavBuffer = encodeWav(pcmBuffer);
    const tmpPath = join(this.tmpDir, `${uuid()}.wav`);

    try {
      writeFileSync(tmpPath, wavBuffer);

      const whisperFn = await loadWhisper();
      const result = await whisperFn(tmpPath, {
        modelName: this.modelName,
        whisperOptions: {
          language: "en",
          word_timestamps: false,
        },
      });

      const text = result
        .map((segment) => segment.speech.trim())
        .join(" ")
        .trim();

      logger.info({ textLength: text.length }, "Transcription complete");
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
