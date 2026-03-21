import { SCROLL_COOLDOWN_MS } from "@evencode/shared";
import {
  OsEventTypeList,
  type EvenHubEvent,
} from "@evenrealities/even_hub_sdk";
import { log } from "../debug.js";

export interface NormalizedEvent {
  kind: "tap" | "doubleTap" | "scrollUp" | "scrollDown" | "unknown";
  source: "list" | "text" | "sys" | "none";
  index?: number;
}

let lastScrollTime = 0;

/**
 * Normalize EvenHub events -- matching the proven cc-g2 pattern.
 *
 * CRITICAL: undefined eventType = tap (ring sends taps with no eventType).
 * This function ALWAYS returns a result (never null) for non-audio events.
 */
export function normalizeHubEvent(event: EvenHubEvent): NormalizedEvent {
  const source: NormalizedEvent["source"] = event.textEvent
    ? "text"
    : event.listEvent
      ? "list"
      : event.sysEvent
        ? "sys"
        : "none";

  const primary = event.textEvent ?? event.listEvent ?? event.sysEvent;
  const rawEventType = primary?.eventType;

  // Extract index from listEvent or jsonData
  const directIndex = event.listEvent?.currentSelectItemIndex;
  const inferredIndex =
    directIndex === undefined
      ? extractIndexFromJsonData((event as Record<string, unknown>).jsonData)
      : undefined;
  const index = directIndex ?? inferredIndex;

  // Map eventType to kind -- undefined = tap (cc-g2 pattern)
  let kind: NormalizedEvent["kind"];
  if (rawEventType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    kind = "doubleTap";
  } else if (rawEventType === OsEventTypeList.SCROLL_TOP_EVENT) {
    kind = "scrollUp";
  } else if (rawEventType === OsEventTypeList.SCROLL_BOTTOM_EVENT) {
    kind = "scrollDown";
  } else if (rawEventType === OsEventTypeList.CLICK_EVENT || rawEventType === undefined) {
    // Explicit CLICK_EVENT or undefined eventType = tap
    kind = "tap";
  } else {
    kind = "unknown";
  }

  log(`normalize: src=${source} rawType=${rawEventType} kind=${kind} idx=${index}`);

  // Apply scroll cooldown
  if ((kind === "scrollUp" || kind === "scrollDown") && !checkScrollCooldown()) {
    return { kind: "unknown", source, index };
  }

  return { kind, source, index };
}

function extractIndexFromJsonData(jsonData: unknown): number | undefined {
  let payload = jsonData;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return undefined;
    }
  }
  if (!payload || typeof payload !== "object") return undefined;

  const candidate = payload as Record<string, unknown>;
  const nestedListEvent = candidate.listEvent;
  if (nestedListEvent && typeof nestedListEvent === "object") {
    const nestedIndex = extractIndexFromJsonData(nestedListEvent);
    if (typeof nestedIndex === "number") return nestedIndex;
  }
  const value =
    candidate.currentSelectItemIndex ??
    candidate.index ??
    candidate.selectedIndex ??
    candidate.currentIndex;
  return typeof value === "number" ? value : undefined;
}

function checkScrollCooldown(): boolean {
  const now = Date.now();
  if (now - lastScrollTime < SCROLL_COOLDOWN_MS) {
    return false;
  }
  lastScrollTime = now;
  return true;
}
