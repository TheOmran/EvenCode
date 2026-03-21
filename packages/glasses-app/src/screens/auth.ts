import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";
import type { Renderer } from "../display/renderer.js";
import { authRebuild, CONTAINER_CONTENT } from "../display/layouts.js";
import { ApiClient } from "../api/client.js";
import { getToken, setToken } from "../api/auth.js";

declare global {
  interface Window {
    __EVENCODE_TOKEN__?: string;
  }
}

export async function showAuthScreen(
  renderer: Renderer,
  bridge: EvenAppBridge,
  serverUrl: string
): Promise<ApiClient | null> {
  await renderer.rebuild(authRebuild());
  await renderer.updateText(CONTAINER_CONTENT, "Connecting...");

  // Token sources in priority order
  const injectedToken = window.__EVENCODE_TOKEN__;
  const urlToken = new URLSearchParams(window.location.search).get("token");
  const storedToken = await getToken(bridge);
  const candidates = [injectedToken, urlToken, storedToken].filter(Boolean) as string[];

  for (const token of candidates) {
    const client = new ApiClient(serverUrl, token);
    try {
      if (await client.verifyAuth()) {
        await setToken(bridge, token);
        await renderer.updateText(CONTAINER_CONTENT, "Connected");
        return client;
      }
    } catch {
      // try next
    }
  }

  await renderer.updateText(CONTAINER_CONTENT, "Scan QR to connect");
  return null;
}
