import type {
  Conversation,
  Message,
  Job,
  CreateConversationResponse,
  ListConversationsResponse,
  GetMessagesResponse,
  AuthVerifyResponse,
} from "@evencode/shared";

export class ApiClient {
  constructor(
    private baseUrl: string,
    private token: string
  ) {}

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const res = await fetch(`${this.baseUrl}/api${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.token}`,
        ...(options.headers ?? {}),
      },
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`API error ${res.status}: ${body}`);
    }

    return res.json() as Promise<T>;
  }

  async verifyAuth(): Promise<boolean> {
    try {
      const data = await this.request<AuthVerifyResponse>("/auth/verify");
      return data.valid;
    } catch {
      return false;
    }
  }

  async listConversations(): Promise<Conversation[]> {
    const data =
      await this.request<ListConversationsResponse>("/conversations");
    return data.conversations;
  }

  async createConversation(title?: string): Promise<Conversation> {
    const data = await this.request<CreateConversationResponse>(
      "/conversations",
      {
        method: "POST",
        body: JSON.stringify({ title }),
      }
    );
    return data.conversation;
  }

  async getMessages(
    conversationId: string,
    since?: string
  ): Promise<{ messages: Message[]; title?: string }> {
    const params = since ? `?since=${encodeURIComponent(since)}` : "";
    const data = await this.request<GetMessagesResponse>(
      `/conversations/${conversationId}/messages${params}`
    );
    return { messages: data.messages, title: data.title };
  }

  async sendText(
    conversationId: string,
    content: string
  ): Promise<{ message: Message; job: Job }> {
    return this.request(`/conversations/${conversationId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content }),
    });
  }

  async sendAudio(
    conversationId: string,
    audioBase64: string
  ): Promise<{ job: Job }> {
    return this.request(`/conversations/${conversationId}/audio`, {
      method: "POST",
      body: JSON.stringify({ audio: audioBase64 }),
    });
  }

  async deleteConversation(conversationId: string): Promise<void> {
    await this.request(`/conversations/${conversationId}`, {
      method: "DELETE",
    });
  }
}
