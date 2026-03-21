import type { MessageRole, MessageType, QuestionData } from "@evencode/shared";

export interface ParsedMessage {
  role: MessageRole;
  content: string;
  messageType: MessageType;
  sessionId?: string;
  question?: QuestionData;
  title?: string;
}

/**
 * Extract a conversation title from Claude's first response.
 * Expects: <title>Short Topic Name</title>
 */
export function extractTitle(text: string): { title: string; cleanText: string } | null {
  const match = text.match(/<title>([\s\S]*?)<\/title>/);
  if (!match) return null;

  const title = match[1].trim();
  if (!title) return null;

  const cleanText = text.replace(match[0], "").trim();
  return { title, cleanText };
}

/**
 * Extract a structured question from Claude's text response.
 * Expects XML format: <question type="yes_no|choice"><prompt>...</prompt><option>...</option></question>
 */
export function extractQuestion(text: string): { question: QuestionData; cleanText: string } | null {
  const match = text.match(/<question\s+type="(yes_no|choice)">([\s\S]*?)<\/question>/);
  if (!match) return null;

  const [fullMatch, type, inner] = match;

  const promptMatch = inner.match(/<prompt>([\s\S]*?)<\/prompt>/);
  const prompt = promptMatch ? promptMatch[1].trim() : "";
  if (!prompt) return null;

  let options: string[];
  if (type === "yes_no") {
    options = ["Yes", "No"];
  } else {
    const optionMatches = [...inner.matchAll(/<option>([\s\S]*?)<\/option>/g)];
    options = optionMatches.map((m) => m[1].trim());
    if (options.length === 0) return null;
  }

  const cleanText = text.replace(fullMatch, "").trim();

  return {
    question: { type: type as QuestionData["type"], prompt, options },
    cleanText,
  };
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
          let processedText = textBlocks;
          let title: string | undefined;
          let question: QuestionData | undefined;

          // Extract title tag if present
          const titleResult = extractTitle(processedText);
          if (titleResult) {
            title = titleResult.title;
            processedText = titleResult.cleanText;
          }

          // Extract question tag if present
          const questionResult = extractQuestion(processedText);
          if (questionResult) {
            question = questionResult.question;
          }

          return {
            role: "assistant",
            content: processedText,
            messageType: "text",
            ...(question && { question }),
            ...(title && { title }),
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
