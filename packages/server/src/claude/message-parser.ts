import type { MessageRole, MessageType } from "@evencode/shared";

export interface ParsedMessage {
  role: MessageRole;
  content: string;
  messageType: MessageType;
  sessionId?: string;
}

/**
 * Parse SDK messages from the Claude Agent SDK into our message format.
 * The SDK emits a stream of messages with different types.
 */
export function parseSDKMessage(msg: Record<string, unknown>): ParsedMessage | null {
  const type = msg.type as string | undefined;

  // System/init message -- capture session_id
  if (type === "system" && msg.subtype === "init") {
    const sessionId = msg.session_id as string | undefined;
    return {
      role: "system",
      content: "Session initialized",
      messageType: "status",
      sessionId,
    };
  }

  // Assistant text message
  if (type === "assistant") {
    const message = msg.message as Record<string, unknown> | undefined;
    if (message) {
      const content = message.content as Array<Record<string, unknown>> | undefined;
      if (content) {
        const textBlocks = content
          .filter((block) => block.type === "text")
          .map((block) => block.text as string)
          .join("\n");

        if (textBlocks) {
          return {
            role: "assistant",
            content: textBlocks,
            messageType: "text",
          };
        }
      }
    }
  }

  // Result messages
  if (type === "result") {
    const subtype = msg.subtype as string | undefined;
    if (subtype === "error") {
      return {
        role: "system",
        content: (msg.error as string) ?? "Unknown error",
        messageType: "error",
      };
    }
    if (subtype === "success") {
      return {
        role: "system",
        content: "Query completed",
        messageType: "status",
      };
    }
  }

  return null;
}
