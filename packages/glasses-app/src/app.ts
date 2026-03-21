import type { EvenAppBridge, EvenHubEvent } from "@evenrealities/even_hub_sdk";
import type { ApiClient } from "./api/client.js";
import { Renderer } from "./display/renderer.js";
import { AudioCapture } from "./audio/capture.js";
import { PollingManager } from "./polling/manager.js";
import { normalizeHubEvent, type NormalizedEvent } from "./events/normalize.js";
import {
  type AppState,
  Screen,
  initialState,
  transitionToHome,
  transitionToConversation,
  transitionToRecording,
  transitionToConfirmDelete,
  transitionToConfirmNew,
  transitionToQuestion,
} from "./screens/state-machine.js";
import { showHomeScreen, buildHomeItems } from "./screens/home.js";
import { showConversationScreen, scrollPage, refreshMessages, getFormattedChat, resetConversationState } from "./screens/conversation.js";
import { startInlineAnimation, stopInlineAnimation } from "./screens/recording.js";
import { homeRebuild, questionRebuild, HINT_START, HINT_BACK } from "./display/layouts.js";
import type { Conversation } from "@evencode/shared";
import { log } from "./debug.js";

/** Cooldown after dialog dismissals to prevent tap-through (cc-g2 pattern) */
const INPUT_COOLDOWN_MS = 500;

export class App {
  private state: AppState;
  private renderer: Renderer;
  private capture: AudioCapture;
  private polling: PollingManager;
  private conversations: Conversation[] = [];
  private menuIndex = 0;
  private confirmChoice = 0;
  private cooldownUntil = 0;

  constructor(
    private bridge: EvenAppBridge,
    private client: ApiClient
  ) {
    this.state = initialState();
    this.renderer = new Renderer(bridge);
    this.capture = new AudioCapture(bridge);
    this.polling = new PollingManager(this.renderer, this.client);
  }

  async start(): Promise<void> {
    this.bridge.onEvenHubEvent((event: EvenHubEvent) => {
      if (event.audioEvent) return;

      log(`RAW: list=${JSON.stringify(event.listEvent)} text=${JSON.stringify(event.textEvent)} sys=${JSON.stringify(event.sysEvent)}`);

      const normalized = normalizeHubEvent(event);
      if (normalized.kind === "unknown") return;

      // Debounce after dialog dismissals
      if (Date.now() < this.cooldownUntil) {
        log(`[cooldown] ignoring ${normalized.kind}`);
        return;
      }

      log(`Event: ${normalized.kind} src=${normalized.source} idx=${normalized.index} screen=${this.state.screen}`);
      this.handleEvent(normalized).catch(
        (err) => log(`handleEvent error: ${err}`)
      );
    });

    this.polling.setOnQuestion((payload) => {
      const options = [...payload.question.options, "Reply with voice"];
      this.confirmChoice = 0;
      this.state = transitionToQuestion(
        this.state,
        payload.question.prompt,
        options,
        payload.messageId
      );
      this.polling.stop();
      this.renderer.rebuild(
        questionRebuild(payload.question.prompt, options, 0)
      );
    });

    this.state = transitionToHome(this.state);
    this.conversations = await showHomeScreen(this.renderer, this.client);
    this.polling.start(this.state);
  }

  private async handleEvent(e: NormalizedEvent): Promise<void> {
    const isTap = e.kind === "tap";
    const isDoubleTap = e.kind === "doubleTap";
    const isScrollUp = e.kind === "scrollUp";
    const isScrollDown = e.kind === "scrollDown";

    switch (this.state.screen) {
      case Screen.HOME:
        await this.handleHome(isTap, isDoubleTap, isScrollUp, isScrollDown);
        break;
      case Screen.CONVERSATION:
        await this.handleConversation(isTap, isDoubleTap, isScrollUp, isScrollDown);
        break;
      case Screen.RECORDING:
        await this.handleRecording(isTap, isDoubleTap);
        break;
      case Screen.CONFIRM_DELETE:
        await this.handleConfirmDelete(isTap, isDoubleTap, isScrollUp, isScrollDown);
        break;
      case Screen.CONFIRM_NEW:
        await this.handleConfirmNew(isTap, isDoubleTap, isScrollUp, isScrollDown);
        break;
      case Screen.QUESTION:
        await this.handleQuestion(isTap, isDoubleTap, isScrollUp, isScrollDown);
        break;
    }
  }

  // ── HOME ──────────────────────────────────────────────────
  // Double tap checked first (cc-g2 pattern), then scroll, then tap
  private async handleHome(
    isTap: boolean, isDoubleTap: boolean,
    isScrollUp: boolean, isScrollDown: boolean
  ): Promise<void> {
    const total = this.conversations.length + 1;

    if (isDoubleTap) {
      if (this.menuIndex === 0) return; // Can't close "+ New Session"
      const conv = this.conversations[this.menuIndex - 1];
      if (conv) {
        this.polling.stop();
        this.confirmChoice = 0;
        this.state = transitionToConfirmDelete(this.state, conv.id, conv.title);
        await this.renderer.rebuild(
          questionRebuild(`Close "${conv.title}"?`, ["Yes", "No"], 0, HINT_BACK)
        );
      }
    } else if (isScrollUp && this.menuIndex > 0) {
      this.menuIndex--;
      await this.renderMenu();
    } else if (isScrollDown && this.menuIndex < total - 1) {
      this.menuIndex++;
      await this.renderMenu();
    } else if (isTap) {
      if (this.menuIndex === 0) {
        // Confirm before starting new session
        this.polling.stop();
        this.confirmChoice = 1; // Default to "No"
        this.state = transitionToConfirmNew(this.state);
        await this.renderer.rebuild(
          questionRebuild("Start new session?", ["Yes", "No"], 1, HINT_BACK)
        );
      } else {
        const conv = this.conversations[this.menuIndex - 1];
        if (conv) {
          await this.openConversation(conv.id, conv.title);
        }
      }
    }
  }

  // ── CONVERSATION ──────────────────────────────────────────
  private async handleConversation(
    isTap: boolean, isDoubleTap: boolean,
    isScrollUp: boolean, isScrollDown: boolean
  ): Promise<void> {
    if (isDoubleTap) {
      await this.goHome();
    } else if (isScrollUp || isScrollDown) {
      const direction = isScrollUp ? "up" : "down";
      const newPage = scrollPage(this.state, direction);
      if (newPage !== this.state.pageIndex) {
        this.state.pageIndex = newPage;
        // Re-fetch and render the page
        await refreshMessages(this.renderer, this.client, this.state);
      }
    } else if (isTap) {
      // Tap in conversation = start recording (overlay on existing messages)
      if (this.state.conversationId) {
        this.polling.stop();
        const chat = getFormattedChat();
        this.state = transitionToRecording(this.state, "capturing");
        const title = this.state.conversationTitle ?? "Chat";
        startInlineAnimation(this.renderer, title, "listening", chat);
        await this.capture.start();
      }
    }
  }

  // ── RECORDING ─────────────────────────────────────────────
  private async handleRecording(isTap: boolean, isDoubleTap: boolean): Promise<void> {
    const title = this.state.conversationTitle ?? "Chat";
    const chat = getFormattedChat();

    if (isDoubleTap) {
      // Cancel recording
      stopInlineAnimation();
      if (this.capture.isCapturing) {
        await this.capture.stop();
      }
      if (!this.state.conversationId) {
        await this.goHome();
      } else {
        await this.openConversation(this.state.conversationId, title);
      }
    } else if (isTap) {
      if (!this.capture.isCapturing) return;

      const pcmData = await this.capture.stop();
      startInlineAnimation(this.renderer, title, "transcribing", chat);

      if (pcmData.length === 0) {
        log("No audio captured");
        stopInlineAnimation();
        if (!this.state.conversationId) {
          await this.goHome();
        } else {
          await this.openConversation(this.state.conversationId, title);
        }
        return;
      }

      // Lazily create conversation if needed
      let convId = this.state.conversationId;
      if (!convId) {
        resetConversationState();
        const conv = await this.client.createConversation();
        convId = conv.id;
        this.state = transitionToConversation(this.state, conv.id, conv.title);
      }

      // Encode and send
      const base64 = uint8ToBase64(pcmData);
      log(`Audio: ${pcmData.length} bytes -> ${base64.length} chars`);

      await this.client.sendAudio(convId, base64);

      // Transition to conversation state, let polling render when messages arrive
      this.state = transitionToConversation(this.state, convId, this.state.conversationTitle ?? title);
      resetConversationState();
      this.polling.start(this.state);
    }
  }

  // ── CONFIRM DELETE ────────────────────────────────────────
  private async handleConfirmDelete(
    isTap: boolean, isDoubleTap: boolean,
    isScrollUp: boolean, isScrollDown: boolean
  ): Promise<void> {
    if (isDoubleTap) {
      this.setCooldown();
      await this.goHome();
    } else if (isScrollUp || isScrollDown) {
      this.confirmChoice = this.confirmChoice === 0 ? 1 : 0;
      const title = this.state.deleteConversationTitle ?? "";
      await this.renderer.rebuild(
        questionRebuild(`Close "${title}"?`, ["Yes", "No"], this.confirmChoice, HINT_BACK)
      );
    } else if (isTap) {
      if (this.confirmChoice === 0 && this.state.deleteConversationId) {
        await this.client.deleteConversation(this.state.deleteConversationId);
      }
      this.setCooldown();
      await this.goHome();
    }
  }

  // ── CONFIRM NEW SESSION ──────────────────────────────────
  private async handleConfirmNew(
    isTap: boolean, isDoubleTap: boolean,
    isScrollUp: boolean, isScrollDown: boolean
  ): Promise<void> {
    if (isDoubleTap) {
      this.setCooldown();
      await this.goHome();
    } else if (isScrollUp || isScrollDown) {
      this.confirmChoice = this.confirmChoice === 0 ? 1 : 0;
      await this.renderer.rebuild(
        questionRebuild("Start new session?", ["Yes", "No"], this.confirmChoice, HINT_BACK)
      );
    } else if (isTap) {
      if (this.confirmChoice === 0) {
        // Yes: start recording for new conversation
        resetConversationState();
        this.state = transitionToRecording(
          transitionToConversation(this.state, "", "New Session"),
          "capturing"
        );
        startInlineAnimation(this.renderer, "New Session", "listening");
        await this.capture.start();
      } else {
        this.setCooldown();
        await this.goHome();
      }
    }
  }

  // ── QUESTION (agent question) ─────────────────────────────
  private async handleQuestion(
    isTap: boolean, isDoubleTap: boolean,
    isScrollUp: boolean, isScrollDown: boolean
  ): Promise<void> {
    const options = this.state.questionOptions;
    const total = options.length;

    if (isDoubleTap) {
      this.setCooldown();
      if (this.state.conversationId) {
        await this.openConversation(
          this.state.conversationId,
          this.state.conversationTitle ?? "Chat"
        );
      }
    } else if (isScrollUp) {
      if (this.confirmChoice > 0) {
        this.confirmChoice--;
        await this.renderer.rebuild(
          questionRebuild(this.state.questionPrompt, options, this.confirmChoice)
        );
      }
    } else if (isScrollDown) {
      if (this.confirmChoice < total - 1) {
        this.confirmChoice++;
        await this.renderer.rebuild(
          questionRebuild(this.state.questionPrompt, options, this.confirmChoice)
        );
      }
    } else if (isTap) {
      const selected = options[this.confirmChoice];
      if (!selected || !this.state.conversationId) return;

      // "Reply with voice" is always the last option
      if (this.confirmChoice === total - 1) {
        // Transition to recording, send transcribed text as the answer
        this.state = transitionToRecording(this.state, "capturing");
        const title = this.state.conversationTitle ?? "Chat";
        const chat = getFormattedChat();
        startInlineAnimation(this.renderer, title, "listening", chat);
        await this.capture.start();
      } else {
        await this.client.sendText(this.state.conversationId, selected);
        this.setCooldown();
        await this.openConversation(
          this.state.conversationId,
          this.state.conversationTitle ?? "Chat"
        );
      }
    }
  }

  // ── Helpers ───────────────────────────────────────────────

  private async renderMenu(): Promise<void> {
    const items = buildHomeItems(this.conversations);
    const hint = this.menuIndex === 0 ? HINT_START : undefined;
    await this.renderer.rebuild(homeRebuild(items, this.menuIndex, hint));
  }

  private async openConversation(id: string, title: string): Promise<void> {
    stopInlineAnimation();
    this.polling.stop();
    this.state = transitionToConversation(this.state, id, title);
    await showConversationScreen(this.renderer, this.client, this.state);
    this.polling.start(this.state);
  }

  private async goHome(): Promise<void> {
    this.polling.stop();
    this.menuIndex = 0;
    this.confirmChoice = 0;
    this.state = transitionToHome(this.state);
    this.conversations = await showHomeScreen(this.renderer, this.client);
    this.polling.start(this.state);
  }

  private setCooldown(): void {
    this.cooldownUntil = Date.now() + INPUT_COOLDOWN_MS;
  }
}

function uint8ToBase64(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary);
}
