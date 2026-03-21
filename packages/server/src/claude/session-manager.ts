import { query } from "@anthropic-ai/claude-code";
import { parseSDKMessage, type ParsedMessage } from "./message-parser.js";
import { logger } from "../utils/logger.js";

const SYSTEM_PROMPT = `You are a coding assistant running on EvenCode smart glasses. Keep responses concise for the small display.

When you need to ask the user a question, use structured XML format:

For yes/no questions:
<question type="yes_no">
<prompt>Should I refactor this function?</prompt>
</question>

For multiple choice:
<question type="choice">
<prompt>Which approach do you prefer?</prompt>
<option>Extract helper function</option>
<option>Inline the logic</option>
<option>Use a class</option>
</question>

Always use these tags when asking questions so the glasses UI can render interactive selection.

On your FIRST response in a conversation, include a short topic title (2-4 words) wrapped in a tag:
<title>Refactor Auth Module</title>
This title summarizes what the conversation is about. Only include it in your first response.`;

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
  private model?: string;

  constructor(model?: string) {
    this.model = model;
  }

  async executeQuery(options: QueryOptions): Promise<QueryResult> {
    const { prompt, conversationId, sessionId, cwd, onMessage } = options;

    logger.debug(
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
        appendSystemPrompt: SYSTEM_PROMPT,
        ...(sessionId ? { resume: sessionId } : {}),
        ...(this.model ? { model: this.model } : {}),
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

    logger.debug(
      { conversationId, messageCount: messages.length, sessionId: resolvedSessionId },
      "Claude query complete"
    );

    return { messages, sessionId: resolvedSessionId };
  }
}
