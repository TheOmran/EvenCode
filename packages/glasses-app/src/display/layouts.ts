import { DISPLAY_WIDTH, DISPLAY_HEIGHT } from "@evencode/shared";
import {
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerProperty,
} from "@evenrealities/even_hub_sdk";

// Container IDs
export const CONTAINER_HEADER = 1;
export const CONTAINER_CONTENT = 2;
export const CONTAINER_HINT = 3;

// Layout dimensions
const CONTENT_X = 8;
const CONTENT_Y = 4;
const CONTENT_W = 560;
const CONTENT_H = 248;
const HINT_X = 438;
const HINT_Y = 260;
const HINT_W = 150;
const HINT_H = 25;

// Conversation header (sticky, above scroll area)
const HEADER_H = 36;
const CHAR_WIDTH_PX = 12;
const HEADER_X_NUDGE = 28; // 5% of 560 ≈ 28px rightward nudge

// Conversation body (below header)
const CONV_BODY_Y = 44;
const CONV_BODY_H = 208;

// Hint text constants (large ascii dot = bullet)
export const HINT_MENU = "  \u2022 open \u2022\u2022 end";
export const HINT_START = "\u2022 start \u2022\u2022 close";
export const HINT_SESSION = "\u2022 record \u2022\u2022 back";
export const HINT_SEND = "\u2022 stop \u2022\u2022 cancel";
export const HINT_BACK = "          \u2022\u2022 back";
export const HINT_QUESTION = "\u2022 select \u2022\u2022 back";

const MAX_VISIBLE_ITEMS = 8;

function emptyHeaderContainer(): TextContainerProperty {
  return new TextContainerProperty({
    containerID: CONTAINER_HEADER,
    xPosition: 0,
    yPosition: 0,
    width: 0,
    height: 0,
    content: "",
    isEventCapture: 0,
  });
}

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
    containerTotalNum: 3,
    textObject: [
      emptyHeaderContainer(),
      contentContainer("EvenCode\nConnecting..."),
      hintContainer(""),
    ],
  });
}

export function authRebuild(): RebuildPageContainer {
  return new RebuildPageContainer({
    containerTotalNum: 3,
    textObject: [
      emptyHeaderContainer(),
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
    containerTotalNum: 3,
    textObject: [
      emptyHeaderContainer(),
      contentContainer(lines.join("\n")),
      hintContainer(hint),
    ],
  });
}

const NO_TITLE = new Set(["New Session", "New Conversation", "Chat", ""]);

function headerContainer(title: string): TextContainerProperty {
  const textWidth = title.length * CHAR_WIDTH_PX;
  const containerWidth = Math.min(textWidth + 40, CONTENT_W);
  const xPos = CONTENT_X + Math.floor((CONTENT_W - containerWidth) / 2) + HEADER_X_NUDGE;
  return new TextContainerProperty({
    containerID: CONTAINER_HEADER,
    xPosition: xPos,
    yPosition: CONTENT_Y,
    width: containerWidth,
    height: HEADER_H,
    content: title,
    isEventCapture: 0,
  });
}

function bodyContainer(content: string): TextContainerProperty {
  return new TextContainerProperty({
    containerID: CONTAINER_CONTENT,
    xPosition: CONTENT_X,
    yPosition: CONV_BODY_Y,
    width: CONTENT_W,
    height: CONV_BODY_H,
    content,
    isEventCapture: 1,
  });
}

export function conversationRebuild(title: string, content = "", hint = HINT_SESSION): RebuildPageContainer {
  const hasTitle = !NO_TITLE.has(title);
  return new RebuildPageContainer({
    containerTotalNum: 3,
    textObject: [
      hasTitle ? headerContainer(title) : emptyHeaderContainer(),
      hasTitle ? bodyContainer(content) : contentContainer(content),
      hintContainer(hint),
    ],
  });
}

export function recordingRebuild(phase: string): RebuildPageContainer {
  return new RebuildPageContainer({
    containerTotalNum: 3,
    textObject: [
      emptyHeaderContainer(),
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
    containerTotalNum: 3,
    textObject: [
      emptyHeaderContainer(),
      contentContainer(lines.join("\n")),
      hintContainer(hint),
    ],
  });
}
