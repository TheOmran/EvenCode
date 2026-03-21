import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";
import { log } from "../debug.js";

/**
 * Collect PCM chunks from the bridge audio stream.
 * Registers the audio handler immediately in the constructor.
 */
export class AudioCapture {
  private chunks: Uint8Array[] = [];
  private _capturing = false;

  constructor(private bridge: EvenAppBridge) {
    // Register audio handler immediately
    this.bridge.onEvenHubEvent((event) => {
      if (!this._capturing) return;

      // Check both paths -- SDK uses audioEvent, some firmware sends via jsonData
      const pcm =
        event.audioEvent?.audioPcm ??
        (event as Record<string, unknown> as { jsonData?: { audioPcm?: Uint8Array } }).jsonData?.audioPcm;

      if (pcm) {
        this.chunks.push(new Uint8Array(pcm));
      }
    });
  }

  async start(): Promise<void> {
    this.chunks = [];
    this._capturing = true;
    await this.bridge.audioControl(true);
    log(`Audio capture started`);
  }

  async stop(): Promise<Uint8Array> {
    this._capturing = false;
    await this.bridge.audioControl(false);

    const totalLength = this.chunks.reduce((sum, c) => sum + c.length, 0);
    log(`Audio capture stopped: ${this.chunks.length} chunks, ${totalLength} bytes`);

    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of this.chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }

    this.chunks = [];
    return result;
  }

  get isCapturing(): boolean {
    return this._capturing;
  }
}
