import type { Renderer } from "../display/renderer.js";
import type { ApiClient } from "../api/client.js";
import {
  conversationRebuild,
  HINT_SESSION,
} from "../display/layouts.js";
import { paginateText } from "../display/pagination.js";
import { stopInlineAnimation, startInlineAnimation, isAnimating } from "./recording.js";
import type { Message, QuestionData } from "@evencode/shared";
import type { AppState } from "./state-machine.js";

export interface PendingQuestion {
  messageId: string;
  question: QuestionData;
}

const MAX_LINE = 46;
let pages: string[] = [];
let lastMessageTimestamp: string | undefined;
let allMessages: Message[] = [];

function wordWrap(text: string, maxLen: number): string {
  const lines: string[] = [];
  for (const raw of text.split("\n")) {
    if (raw.length <= maxLen) {
      lines.push(raw);
      continue;
    }
    let remaining = raw;
    while (remaining.length > maxLen) {
      let breakAt = remaining.lastIndexOf(" ", maxLen);
      if (breakAt <= 0) breakAt = maxLen;
      lines.push(remaining.slice(0, breakAt));
      remaining = remaining.slice(breakAt).trimStart();
    }
    if (remaining) lines.push(remaining);
  }
  return lines.join("\n");
}

function formatChat(messages: Message[]): string {
  if (messages.length === 0) return "No messages yet";

  // Newest message on top
  const lines: string[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const label = msg.role === "user" ? "You:" : "Claude:";
    lines.push(label);

    // For question messages, display the prompt text instead of raw JSON
    let displayContent = msg.content;
    if (msg.message_type === "question") {
      try {
        const parsed = JSON.parse(msg.content);
        displayContent = parsed.question?.prompt ?? parsed.text ?? msg.content;
      } catch {
        // fallback to raw content
      }
    }

    lines.push(wordWrap(displayContent, MAX_LINE));
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}

/** Returns the current formatted chat text for overlay use */
export function getFormattedChat(): string {
  return formatChat(allMessages);
}

/** Resets module state for a fresh conversation */
export function resetConversationState(): void {
  lastMessageTimestamp = undefined;
  allMessages = [];
  pages = [];
}

export async function showConversationScreen(
  renderer: Renderer,
  client: ApiClient,
  state: AppState
): Promise<void> {
  resetConversationState();
  await refreshMessages(renderer, client, state);
}

export async function refreshMessages(
  renderer: Renderer,
  client: ApiClient,
  state: AppState
): Promise<{ messages: Message[]; pendingQuestion: PendingQuestion | null }> {
  if (!state.conversationId) return { messages: [], pendingQuestion: null };

  const result = await client.getMessages(
    state.conversationId,
    lastMessageTimestamp
  );

  // Update title if server has auto-titled the conversation
  if (result.title && result.title !== state.conversationTitle) {
    state.conversationTitle = result.title;
  }

  const newMessages = result.messages;

  // Nothing new — don't touch the screen (keeps animation visible if running)
  if (newMessages.length === 0) return { messages: [], pendingQuestion: null };

  lastMessageTimestamp = newMessages[newMessages.length - 1].created_at;
  allMessages = [...allMessages, ...newMessages];

  const lastMsg = allMessages[allMessages.length - 1];
  const title = state.conversationTitle ?? "Chat";

  // Check if the latest message is a question
  let pendingQuestion: PendingQuestion | null = null;
  const latestNew = newMessages[newMessages.length - 1];
  if (latestNew && latestNew.message_type === "question") {
    try {
      const parsed = JSON.parse(latestNew.content);
      if (parsed.question) {
        pendingQuestion = {
          messageId: latestNew.id,
          question: parsed.question as QuestionData,
        };
      }
    } catch {
      // Not valid JSON, treat as normal message
    }
  }

  // If newest message is from user, Claude hasn't responded yet —
  // show "Claude: Thinking..." with animated dots above the chat
  if (lastMsg && lastMsg.role === "user") {
    const chat = formatChat(allMessages);
    startInlineAnimation(renderer, title, "waiting", chat);
    return { messages: newMessages, pendingQuestion };
  }

  // Claude has responded — render full conversation, stop animation
  const formatted = formatChat(allMessages);
  pages = paginateText(formatted);
  state.totalPages = pages.length;
  state.pageIndex = 0;

  const pageText = pages[state.pageIndex] ?? "";

  stopInlineAnimation();
  await renderer.rebuild(
    conversationRebuild(title, pageText, HINT_SESSION)
  );

  return { messages: newMessages, pendingQuestion };
}

export function scrollPage(
  state: AppState,
  direction: "up" | "down"
): number {
  if (direction === "down" && state.pageIndex < pages.length - 1) {
    return state.pageIndex + 1;
  }
  if (direction === "up" && state.pageIndex > 0) {
    return state.pageIndex - 1;
  }
  return state.pageIndex;
}
