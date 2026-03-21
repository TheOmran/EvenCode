import type { Renderer } from "../display/renderer.js";
import type { ApiClient } from "../api/client.js";
import { homeRebuild, HINT_START } from "../display/layouts.js";
import type { Conversation } from "@evencode/shared";

export function buildHomeItems(conversations: Conversation[]): string[] {
  return [
    "+ Start a new session...",
    ...conversations.map(
      (c) => `${c.title}${c.claude_session_id ? " *" : ""}`
    ),
  ];
}

export async function showHomeScreen(
  renderer: Renderer,
  client: ApiClient,
  selectedIndex = 0
): Promise<Conversation[]> {
  const conversations = await client.listConversations();
  const hint = selectedIndex === 0 ? HINT_START : undefined;
  await renderer.rebuild(homeRebuild(buildHomeItems(conversations), selectedIndex, hint));
  return conversations;
}

export async function refreshConversationList(
  renderer: Renderer,
  client: ApiClient,
  selectedIndex = 0
): Promise<Conversation[]> {
  const conversations = await client.listConversations();
  const hint = selectedIndex === 0 ? HINT_START : undefined;
  await renderer.rebuild(homeRebuild(buildHomeItems(conversations), selectedIndex, hint));
  return conversations;
}
