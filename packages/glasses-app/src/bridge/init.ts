import {
  waitForEvenAppBridge,
  type EvenAppBridge,
} from "@evenrealities/even_hub_sdk";

/**
 * Initialize the Even App bridge with timeout.
 * Returns null if bridge is unavailable (dev environment).
 */
export async function initBridge(): Promise<EvenAppBridge | null> {
  try {
    const bridge = await Promise.race([
      waitForEvenAppBridge(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Bridge timeout")), 4000)
      ),
    ]);

    console.log("Even App bridge connected");
    return bridge;
  } catch {
    console.warn("Even App bridge not available (dev mode)");
    return null;
  }
}
