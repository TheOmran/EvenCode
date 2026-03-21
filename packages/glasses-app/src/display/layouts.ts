import { DISPLAY_WIDTH, DISPLAY_HEIGHT } from "@evencode/shared";
import {
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerProperty,
} from "@evenrealities/even_hub_sdk";

// Container IDs (matching POC pattern)
export const CONTAINER_CONTENT = 1;
export const CONTAINER_HINT = 2;

// Layout dimensions (matching POC: content + right-aligned hint bar)
const CONTENT_X = 8;
const CONTENT_Y = 4;
const CONTENT_W = 560;
const CONTENT_H = 248;
const HINT_X = 438;
const HINT_Y = 260;
const HINT_W = 150;
const HINT_H = 25;

// Hint text constants (large ascii dot = bullet)
export const HINT_MENU = "  \u2022 open \u2022\u2022 end";
export const HINT_START = "\u2022 start \u2022\u2022 close";
export const HINT_SESSION = "\u2022 record \u2022\u2022 back";
export const HINT_SEND = "\u2022 stop \u2022\u2022 cancel";
export const HINT_BACK = "          \u2022\u2022 back";
export const HINT_QUESTION = "\u2022 select \u2022\u2022 back";

const MAX_VISIBLE_ITEMS = 8;

function contentContainer(content: string): TextContainerProperty {
  return new TextContainerProperty({
    containerID: CONTAINER_CONTENT,
    xPosition: CONTENT_X,
    yPosition: CONTENT_Y,
    width: CONTENT_W,
    height: CONTENT_H,
    content,
    isEventCapture: 1,
  });
}

function hintContainer(hint: string): TextContainerProperty {
  return new TextContainerProperty({
    containerID: CONTAINER_HINT,
    xPosition: HINT_X,
    yPosition: HINT_Y,
    width: HINT_W,
    height: HINT_H,
    content: hint,
    isEventCapture: 0,
  });
}

export function authStartup(): CreateStartUpPageContainer {
  return new CreateStartUpPageContainer({
    containerTotalNum: 2,
    textObject: [
      contentContainer("EvenCode\nConnecting..."),
      hintContainer(""),
    ],
  });
}

export function authRebuild(): RebuildPageContainer {
  return new RebuildPageContainer({
    containerTotalNum: 2,
    textObject: [
      contentContainer("EvenCode\nConnecting..."),
      hintContainer(""),
    ],
  });
}

export function homeRebuild(items: string[] = [], selectedIndex = 0, hint = HINT_MENU): RebuildPageContainer {
  let start = 0;
  if (items.length > MAX_VISIBLE_ITEMS) {
    start = Math.min(
      Math.max(0, selectedIndex - Math.floor(MAX_VISIBLE_ITEMS / 2)),
      items.length - MAX_VISIBLE_ITEMS
    );
  }
  const end = Math.min(start + MAX_VISIBLE_ITEMS, items.length);

  const lines: string[] = ["✨ EvenCode", ""];
  for (let i = start; i < end; i++) {
    const cursor = i === selectedIndex ? "> " : "  ";
    lines.push(cursor + items[i]);
  }

  return new RebuildPageContainer({
    containerTotalNum: 2,
    textObject: [
      contentContainer(lines.join("\n")),
      hintContainer(hint),
    ],
  });
}

export function conversationRebuild(title: string, content = "", hint = HINT_SESSION): RebuildPageContainer {
  const header = title ? `-- ${title} --\n` : "";
  return new RebuildPageContainer({
    containerTotalNum: 2,
    textObject: [
      contentContainer(header + content),
      hintContainer(hint),
    ],
  });
}

export function recordingRebuild(phase: string): RebuildPageContainer {
  return new RebuildPageContainer({
    containerTotalNum: 2,
    textObject: [
      contentContainer(phase),
      hintContainer(HINT_SEND),
    ],
  });
}

export function questionRebuild(prompt: string, options: string[], selectedIndex = 0, hint = HINT_QUESTION): RebuildPageContainer {
  let start = 0;
  if (options.length > MAX_VISIBLE_ITEMS) {
    start = Math.min(
      Math.max(0, selectedIndex - Math.floor(MAX_VISIBLE_ITEMS / 2)),
      options.length - MAX_VISIBLE_ITEMS
    );
  }
  const end = Math.min(start + MAX_VISIBLE_ITEMS, options.length);

  const lines: string[] = [prompt, ""];
  for (let i = start; i < end; i++) {
    const cursor = i === selectedIndex ? "> " : "  ";
    lines.push(cursor + options[i]);
  }
  return new RebuildPageContainer({
    containerTotalNum: 2,
    textObject: [
      contentContainer(lines.join("\n")),
      hintContainer(hint),
    ],
  });
}
