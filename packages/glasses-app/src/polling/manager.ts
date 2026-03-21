import { POLL_INTERVAL_ACTIVE_MS, POLL_INTERVAL_HOME_MS } from "@evencode/shared";
import type { QuestionData } from "@evencode/shared";
import type { Renderer } from "../display/renderer.js";
import type { ApiClient } from "../api/client.js";
import type { AppState } from "../screens/state-machine.js";
import { Screen } from "../screens/state-machine.js";
import { refreshConversationList } from "../screens/home.js";
import { refreshMessages } from "../screens/conversation.js";

export interface OnQuestionPayload {
  messageId: string;
  question: QuestionData;
}

export class PollingManager {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastHash = "";
  private onQuestion: ((payload: OnQuestionPayload) => void) | null = null;

  constructor(
    private renderer: Renderer,
    private client: ApiClient
  ) {}

  setOnQuestion(cb: (payload: OnQuestionPayload) => void): void {
    this.onQuestion = cb;
  }

  start(state: AppState): void {
    this.stop();

    const interval =
      state.screen === Screen.CONVERSATION
        ? POLL_INTERVAL_ACTIVE_MS
        : POLL_INTERVAL_HOME_MS;

    this.intervalId = setInterval(async () => {
      if (this.renderer.isRendering) return;

      try {
        if (state.screen === Screen.HOME) {
          const conversations = await this.client.listConversations();
          const hash = JSON.stringify(
            conversations.map((c) => `${c.id}:${c.updated_at}`)
          );
          if (hash !== this.lastHash) {
            this.lastHash = hash;
            await refreshConversationList(this.renderer, this.client);
          }
        } else if (
          state.screen === Screen.CONVERSATION &&
          state.conversationId
        ) {
          const result = await refreshMessages(this.renderer, this.client, state);
          if (result.pendingQuestion && this.onQuestion) {
            this.onQuestion({
              messageId: result.pendingQuestion.messageId,
              question: result.pendingQuestion.question,
            });
          }
        }
      } catch (err) {
        console.error("Polling error:", err);
      }
    }, interval);
  }

  stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.lastHash = "";
  }
}
