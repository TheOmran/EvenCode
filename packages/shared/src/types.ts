// --- Conversations ---

export interface Conversation {
  id: string;
  title: string;
  claude_session_id: string | null;
  worktree_path: string | null;
  branch_name: string | null;
  status: ConversationStatus;
  created_at: string;
  updated_at: string;
}

export type ConversationStatus = "active" | "archived";

// --- Messages ---

export interface Message {
  id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  message_type: MessageType;
  created_at: string;
}

export type MessageRole = "user" | "assistant" | "system";
export type MessageType = "text" | "error" | "status" | "question";

// --- Question Data (structured questions from Claude) ---

export type QuestionType = "yes_no" | "choice";

export interface QuestionData {
  type: QuestionType;
  prompt: string;
  options: string[];
}

// --- Jobs ---

export interface Job {
  id: string;
  conversation_id: string;
  job_type: JobType;
  status: JobStatus;
  payload: string;
  result: string | null;
  attempts: number;
  max_attempts: number;
  created_at: string;
  updated_at: string;
}

export type JobType = "claude_query" | "transcribe";
export type JobStatus = "pending" | "active" | "completed" | "failed";

// --- Questions (from Claude) ---

export interface Question {
  id: string;
  message_id: string;
  prompt: string;
  options: string[];
  selected_option: number | null;
}

// --- API Request/Response shapes ---

export interface CreateConversationRequest {
  title?: string;
}

export interface CreateConversationResponse {
  conversation: Conversation;
}

export interface ListConversationsResponse {
  conversations: Conversation[];
}

export interface GetConversationResponse {
  conversation: Conversation;
}

export interface SendTextMessageRequest {
  content: string;
}

export interface SendAudioMessageRequest {
  audio: string; // base64 PCM
  sample_rate?: number;
}

export interface GetMessagesResponse {
  messages: Message[];
  title?: string;
}

export interface GetJobResponse {
  job: Job;
}

export interface RetryJobResponse {
  job: Job;
}

export interface HealthResponse {
  status: "ok";
  uptime: number;
  version: string;
}

export interface AuthVerifyResponse {
  valid: boolean;
}

export interface QRCodeResponse {
  url: string;
  qr_data_url: string;
}

export interface ErrorResponse {
  error: string;
  details?: string;
}
