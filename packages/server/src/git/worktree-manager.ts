import { simpleGit, type SimpleGit } from "simple-git";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { join, basename } from "node:path";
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

  async create(shortId: string): Promise<{
    worktreePath: string;
    branchName: string;
  }> {
    const branchName = `glasses/${shortId}`;
    const worktreePath = join(this.worktreeBase, shortId);

    await this.git.raw([
      "worktree",
      "add",
      worktreePath,
      "-b",
      branchName,
    ]);

    logger.debug({ shortId, worktreePath, branchName }, "Worktree created");
    return { worktreePath, branchName };
  }

  async remove(worktreePath: string, branchName: string | null): Promise<void> {
    try {
      await this.git.raw(["worktree", "remove", worktreePath, "--force"]);
    } catch {
      // If git worktree remove fails, force-delete the directory
      if (existsSync(worktreePath)) {
        rmSync(worktreePath, { recursive: true, force: true });
      }
    }

    // Prune stale worktree references
    await this.git.raw(["worktree", "prune"]);

    // Clean up the branch
    if (branchName) {
      try {
        await this.git.raw(["branch", "-D", branchName]);
      } catch {
        // Branch may already be deleted
      }
    }

    logger.debug({ worktreePath }, "Worktree removed");
  }

  /**
   * Prune orphaned worktrees on startup.
   * Removes worktree directories that aren't tracked by any active conversation.
   */
  async pruneOrphans(activeWorktreePaths: Set<string>): Promise<void> {
    // Prune git's internal references to missing worktrees
    await this.git.raw(["worktree", "prune"]);

    // Remove directories in worktreeBase that aren't in the active set
    const { readdirSync } = await import("node:fs");
    const dirs = readdirSync(this.worktreeBase, { withFileTypes: true });

    for (const entry of dirs) {
      if (!entry.isDirectory()) continue;
      const fullPath = join(this.worktreeBase, entry.name);
      if (!activeWorktreePaths.has(fullPath)) {
        try {
          await this.git.raw(["worktree", "remove", fullPath, "--force"]);
        } catch {
          rmSync(fullPath, { recursive: true, force: true });
        }
        // Also remove the branch
        try {
          await this.git.raw(["branch", "-D", `glasses/${entry.name}`]);
        } catch {
          // ignore
        }
        logger.debug({ path: fullPath }, "Pruned orphaned worktree");
      }
    }

    // Final git prune
    await this.git.raw(["worktree", "prune"]);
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
