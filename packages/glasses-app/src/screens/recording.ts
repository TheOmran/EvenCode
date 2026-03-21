import type { Renderer } from "../display/renderer.js";
import {
  conversationRebuild,
  CONTAINER_CONTENT,
  HINT_SEND,
  HINT_SESSION,
} from "../display/layouts.js";

export type InlineStatus = "listening" | "transcribing" | "waiting";

let dotFrame = 0;
let animInterval: ReturnType<typeof setInterval> | null = null;

const DOT_FRAMES = [".", "..", "..."];

function clearAnim(): void {
  if (animInterval) {
    clearInterval(animInterval);
    animInterval = null;
  }
  dotFrame = 0;
}

function buildInlineText(
  status: InlineStatus,
  existingChat: string,
  dots: string
): string {
  const lines: string[] = [];

  switch (status) {
    case "listening":
      lines.push("You:");
      lines.push(`Listening${dots}`);
      break;
    case "transcribing":
      lines.push("You:");
      lines.push(`Understanding${dots}`);
      break;
    case "waiting":
      lines.push("Claude:");
      lines.push(`Thinking${dots}`);
      break;
  }

  if (existingChat && existingChat !== "No messages yet") {
    lines.push("");
    lines.push(existingChat);
  }

  return lines.join("\n");
}

function getHint(status: InlineStatus): string {
  switch (status) {
    case "listening":
      return HINT_SEND;
    case "transcribing":
    case "waiting":
      return HINT_SEND;
    default:
      return HINT_SESSION;
  }
}

export function startInlineAnimation(
  renderer: Renderer,
  title: string,
  status: InlineStatus,
  existingChat = ""
): void {
  clearAnim();

  const dots = DOT_FRAMES[0];
  const text = buildInlineText(status, existingChat, dots);
  const hint = getHint(status);
  renderer.rebuild(conversationRebuild(title, text, hint));

  animInterval = setInterval(() => {
    dotFrame = (dotFrame + 1) % DOT_FRAMES.length;
    const d = DOT_FRAMES[dotFrame];
    const t = buildInlineText(status, existingChat, d);
    renderer.updateText(CONTAINER_CONTENT, `-- ${title} --\n` + t);
  }, 500);
}

export function stopInlineAnimation(): void {
  clearAnim();
}

export function isAnimating(): boolean {
  return animInterval !== null;
}
