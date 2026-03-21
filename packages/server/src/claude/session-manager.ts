import { query } from "@anthropic-ai/claude-code";
import { parseSDKMessage, type ParsedMessage } from "./message-parser.js";
import { logger } from "../utils/logger.js";

export interface QueryOptions {
  prompt: string;
  conversationId: string;
  sessionId?: string;
  cwd: string;
  onMessage?: (msg: ParsedMessage) => void;
}

export interface QueryResult {
  messages: ParsedMessage[];
  sessionId: string | null;
}

export class SessionManager {
  async executeQuery(options: QueryOptions): Promise<QueryResult> {
    const { prompt, conversationId, sessionId, cwd, onMessage } = options;

    logger.info(
      { conversationId, hasSession: !!sessionId },
      "Executing Claude query"
    );

    const messages: ParsedMessage[] = [];
    let resolvedSessionId: string | null = sessionId ?? null;

    const abortController = new AbortController();
    const conversation = query({
      prompt,
      options: {
        allowedTools: [],
        maxTurns: 30,
        ...(sessionId ? { resume: sessionId } : {}),
      },
      cwd,
      abortController,
    } as Parameters<typeof query>[0]);

    for await (const event of conversation) {
      const msg = event as Record<string, unknown>;
      const parsed = parseSDKMessage(msg);

      if (parsed) {
        if (parsed.sessionId) {
          resolvedSessionId = parsed.sessionId;
        }
        messages.push(parsed);
        onMessage?.(parsed);
      }
    }

    logger.info(
      { conversationId, messageCount: messages.length, sessionId: resolvedSessionId },
      "Claude query complete"
    );

    return { messages, sessionId: resolvedSessionId };
  }
}
