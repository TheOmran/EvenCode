import { simpleGit, type SimpleGit } from "simple-git";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { logger } from "../utils/logger.js";

export class WorktreeManager {
  private git: SimpleGit;

  constructor(
    private repoPath: string,
    private worktreeBase: string
  ) {
    this.git = simpleGit(repoPath);
    mkdirSync(worktreeBase, { recursive: true });
  }

  async create(conversationId: string): Promise<{
    worktreePath: string;
    branchName: string;
  }> {
    const branchName = `glasses/${conversationId}`;
    const worktreePath = join(this.worktreeBase, conversationId);

    await this.git.raw([
      "worktree",
      "add",
      worktreePath,
      "-b",
      branchName,
    ]);

    logger.info({ conversationId, worktreePath, branchName }, "Worktree created");
    return { worktreePath, branchName };
  }

  async remove(conversationId: string): Promise<void> {
    const worktreePath = join(this.worktreeBase, conversationId);

    await this.git.raw(["worktree", "remove", worktreePath, "--force"]);

    // Clean up the branch
    const branchName = `glasses/${conversationId}`;
    try {
      await this.git.raw(["branch", "-D", branchName]);
    } catch {
      // Branch may already be deleted
    }

    logger.info({ conversationId }, "Worktree removed");
  }

  async list(): Promise<string[]> {
    const result = await this.git.raw(["worktree", "list", "--porcelain"]);
    const paths: string[] = [];
    for (const line of result.split("\n")) {
      if (line.startsWith("worktree ") && line.includes(this.worktreeBase)) {
        paths.push(line.replace("worktree ", ""));
      }
    }
    return paths;
  }
}
