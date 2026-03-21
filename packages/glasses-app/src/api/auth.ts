import type { EvenAppBridge } from "@evenrealities/even_hub_sdk";

const TOKEN_KEY = "evencode_auth_token";
const SERVER_URL_KEY = "evencode_server_url";

export async function getToken(bridge: EvenAppBridge): Promise<string | null> {
  try {
    const val = await bridge.getLocalStorage(TOKEN_KEY);
    return val || null;
  } catch {
    return null;
  }
}

export async function setToken(bridge: EvenAppBridge, token: string): Promise<void> {
  await bridge.setLocalStorage(TOKEN_KEY, token);
}

export async function getServerUrl(bridge: EvenAppBridge): Promise<string | null> {
  try {
    const val = await bridge.getLocalStorage(SERVER_URL_KEY);
    return val || null;
  } catch {
    return null;
  }
}

export async function setServerUrl(bridge: EvenAppBridge, url: string): Promise<void> {
  await bridge.setLocalStorage(SERVER_URL_KEY, url);
}
