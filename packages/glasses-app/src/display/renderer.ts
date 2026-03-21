import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";
import {
  type CreateStartUpPageContainer,
  type RebuildPageContainer,
  TextContainerUpgrade,
} from "@evenrealities/even_hub_sdk";

/**
 * Display renderer with render lock to serialize SDK calls.
 * All SDK display calls are async and must not overlap.
 */
export class Renderer {
  private rendering = false;
  private queue: Array<() => Promise<void>> = [];
  private _initialized = false;

  constructor(private bridge: EvenAppBridge) {}

  /**
   * Initial layout setup -- called once at startup.
   */
  async init(container: CreateStartUpPageContainer): Promise<void> {
    await this.enqueue(async () => {
      const result = await this.bridge.createStartUpPageContainer(container);
      console.log("createStartUpPageContainer result:", result);
      this._initialized = true;
    });
  }

  /**
   * Full redraw for screen changes.
   */
  async rebuild(container: RebuildPageContainer): Promise<void> {
    await this.enqueue(async () => {
      await this.bridge.rebuildPageContainer(container);
    });
  }

  /**
   * Efficient text-only update (preserves layout).
   */
  async updateText(containerId: number, text: string): Promise<void> {
    await this.enqueue(async () => {
      await this.bridge.textContainerUpgrade(
        new TextContainerUpgrade({
          containerID: containerId,
          content: text,
        })
      );
    });
  }

  get isRendering(): boolean {
    return this.rendering;
  }

  get isInitialized(): boolean {
    return this._initialized;
  }

  private async enqueue(fn: () => Promise<void>): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          await fn();
          resolve();
        } catch (err) {
          console.error("Render error:", err);
          reject(err);
        }
      });
      this.drain();
    });
  }

  private async drain(): Promise<void> {
    if (this.rendering) return;
    this.rendering = true;

    while (this.queue.length > 0) {
      const task = this.queue.shift()!;
      await task();
    }

    this.rendering = false;
  }
}
