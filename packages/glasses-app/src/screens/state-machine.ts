export enum Screen {
  AUTH = "auth",
  HOME = "home",
  CONVERSATION = "conversation",
  RECORDING = "recording",
  QUESTION = "question",
  CONFIRM_DELETE = "confirm_delete",
  CONFIRM_NEW = "confirm_new",
}

export interface AppState {
  screen: Screen;
  conversationId: string | null;
  conversationTitle: string | null;
  pageIndex: number;
  totalPages: number;
  questionOptions: string[];
  questionPrompt: string;
  questionMessageId: string | null;
  recording: boolean;
  recordingPhase: "capturing" | "transcribing" | "sending" | null;
  deleteConversationId: string | null;
  deleteConversationTitle: string | null;
}

export function initialState(): AppState {
  return {
    screen: Screen.AUTH,
    conversationId: null,
    conversationTitle: null,
    pageIndex: 0,
    totalPages: 0,
    questionOptions: [],
    questionPrompt: "",
    questionMessageId: null,
    recording: false,
    recordingPhase: null,
    deleteConversationId: null,
    deleteConversationTitle: null,
  };
}

export function transitionToHome(state: AppState): AppState {
  return {
    ...state,
    screen: Screen.HOME,
    conversationId: null,
    conversationTitle: null,
    pageIndex: 0,
  };
}

export function transitionToConversation(
  state: AppState,
  conversationId: string,
  title: string
): AppState {
  return {
    ...state,
    screen: Screen.CONVERSATION,
    conversationId,
    conversationTitle: title,
    pageIndex: 0,
  };
}

export function transitionToRecording(
  state: AppState,
  phase: "capturing" | "transcribing" | "sending"
): AppState {
  return {
    ...state,
    screen: Screen.RECORDING,
    recording: phase === "capturing",
    recordingPhase: phase,
  };
}

export function transitionToConfirmDelete(
  state: AppState,
  conversationId: string,
  title: string
): AppState {
  return {
    ...state,
    screen: Screen.CONFIRM_DELETE,
    deleteConversationId: conversationId,
    deleteConversationTitle: title,
  };
}

export function transitionToConfirmNew(state: AppState): AppState {
  return {
    ...state,
    screen: Screen.CONFIRM_NEW,
  };
}

export function transitionToQuestion(
  state: AppState,
  prompt: string,
  options: string[],
  messageId: string
): AppState {
  return {
    ...state,
    screen: Screen.QUESTION,
    questionPrompt: prompt,
    questionOptions: options,
    questionMessageId: messageId,
  };
}
