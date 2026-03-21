import { initBridge } from "./bridge/init.js";
import { Renderer } from "./display/renderer.js";
import { authStartup, authRebuild, CONTAINER_CONTENT } from "./display/layouts.js";
import { showAuthScreen } from "./screens/auth.js";
import { getServerUrl, setServerUrl } from "./api/auth.js";
import { App } from "./app.js";
import { log } from "./debug.js";

async function bootstrap(): Promise<void> {
  log("EvenCode starting...");

  const bridge = await initBridge();

  if (!bridge) {
    log("No bridge -- dev mode");
    return;
  }

  log("Bridge connected!");

  // Log ALL raw events from the bridge for debugging
  bridge.onEvenHubEvent((event) => {
    log(`RAW EVENT: ${JSON.stringify(event, (_k, v) => v instanceof Uint8Array ? `[Uint8Array ${v.length}]` : v)}`);
  });

  const renderer = new Renderer(bridge);

  try {
    await renderer.init(authStartup());
    log("Startup container created");
  } catch (err) {
    log(`createStartUp FAILED: ${err instanceof Error ? err.message : err}`);
    try {
      await renderer.rebuild(authRebuild());
    } catch {
      return;
    }
  }

  const serverUrl = window.location.origin;
  log(`Server: ${serverUrl}`);

  await setServerUrl(bridge, serverUrl).catch(() => {});

  const client = await showAuthScreen(renderer, bridge, serverUrl);

  if (!client) {
    log("Auth failed");
    return;
  }

  log("Auth OK, starting app...");
  const app = new App(bridge, client);
  await app.start();
  log("App running! Waiting for events...");
}

declare global {
  interface Window {
    __EVENCODE_TOKEN__?: string;
  }
}

bootstrap().catch((err) => {
  log(`FATAL: ${err instanceof Error ? err.stack ?? err.message : String(err)}`);
});
