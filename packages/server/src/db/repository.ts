import type Database from "better-sqlite3";
import { v4 as uuid } from "uuid";
import type {
  Conversation,
  ConversationStatus,
  Message,
  MessageRole,
  MessageType,
  Job,
  JobType,
  JobStatus,
} from "@evencode/shared";

export class Repository {
  private stmts: ReturnType<typeof this.prepareStatements>;

  constructor(private db: Database.Database) {
    this.stmts = this.prepareStatements();
  }

  private prepareStatements() {
    return {
      createConversation: this.db.prepare<
        [string, string, string | null, string | null]
      >(
        `INSERT INTO conversations (id, title, worktree_path, branch_name)
         VALUES (?, ?, ?, ?)`
      ),
      getConversation: this.db.prepare<[string]>(
        `SELECT * FROM conversations WHERE id = ?`
      ),
      listConversations: this.db.prepare(
        `SELECT * FROM conversations WHERE status = 'active' ORDER BY updated_at DESC`
      ),
      updateConversationSession: this.db.prepare<[string, string]>(
        `UPDATE conversations SET claude_session_id = ?, updated_at = datetime('now') WHERE id = ?`
      ),
      updateConversationStatus: this.db.prepare<[ConversationStatus, string]>(
        `UPDATE conversations SET status = ?, updated_at = datetime('now') WHERE id = ?`
      ),
      updateConversationTitle: this.db.prepare<[string, string]>(
        `UPDATE conversations SET title = ?, updated_at = datetime('now') WHERE id = ?`
      ),
      addMessage: this.db.prepare<
        [string, string, MessageRole, string, MessageType]
      >(
        `INSERT INTO messages (id, conversation_id, role, content, message_type)
         VALUES (?, ?, ?, ?, ?)`
      ),
      getMessages: this.db.prepare<[string]>(
        `SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC`
      ),
      getMessagesSince: this.db.prepare<[string, string]>(
        `SELECT * FROM messages WHERE conversation_id = ? AND created_at > ? ORDER BY created_at ASC`
      ),
      createJob: this.db.prepare<
        [string, string, JobType, string, number]
      >(
        `INSERT INTO jobs (id, conversation_id, job_type, payload, max_attempts)
         VALUES (?, ?, ?, ?, ?)`
      ),
      getJob: this.db.prepare<[string]>(
        `SELECT * FROM jobs WHERE id = ?`
      ),
      updateJobStatus: this.db.prepare<[JobStatus, number, string | null, string]>(
        `UPDATE jobs SET status = ?, attempts = ?, result = ?, updated_at = datetime('now') WHERE id = ?`
      ),
    };
  }

  createConversation(
    title: string,
    worktreePath: string | null,
    branchName: string | null
  ): Conversation {
    const id = uuid();
    this.stmts.createConversation.run(id, title, worktreePath, branchName);
    return this.stmts.getConversation.get(id) as Conversation;
  }

  getConversation(id: string): Conversation | undefined {
    return this.stmts.getConversation.get(id) as Conversation | undefined;
  }

  listConversations(): Conversation[] {
    return this.stmts.listConversations.all() as Conversation[];
  }

  updateConversationSession(id: string, sessionId: string): void {
    this.stmts.updateConversationSession.run(sessionId, id);
  }

  updateConversationStatus(id: string, status: ConversationStatus): void {
    this.stmts.updateConversationStatus.run(status, id);
  }

  updateConversationTitle(id: string, title: string): void {
    this.stmts.updateConversationTitle.run(title, id);
  }

  addMessage(
    conversationId: string,
    role: MessageRole,
    content: string,
    messageType: MessageType = "text"
  ): Message {
    const id = uuid();
    this.stmts.addMessage.run(id, conversationId, role, content, messageType);
    return {
      id,
      conversation_id: conversationId,
      role,
      content,
      message_type: messageType,
      created_at: new Date().toISOString(),
    };
  }

  getMessages(conversationId: string, since?: string): Message[] {
    if (since) {
      return this.stmts.getMessagesSince.all(
        conversationId,
        since
      ) as Message[];
    }
    return this.stmts.getMessages.all(conversationId) as Message[];
  }

  createJob(
    conversationId: string,
    jobType: JobType,
    payload: Record<string, unknown>,
    maxAttempts = 3
  ): Job {
    const id = uuid();
    this.stmts.createJob.run(
      id,
      conversationId,
      jobType,
      JSON.stringify(payload),
      maxAttempts
    );
    return this.stmts.getJob.get(id) as Job;
  }

  getJob(id: string): Job | undefined {
    return this.stmts.getJob.get(id) as Job | undefined;
  }

  updateJobStatus(
    id: string,
    status: JobStatus,
    attempts: number,
    result: string | null = null
  ): void {
    this.stmts.updateJobStatus.run(status, attempts, result, id);
  }
}
