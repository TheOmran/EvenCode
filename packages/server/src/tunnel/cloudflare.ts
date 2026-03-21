import { spawn, type ChildProcess } from "node:child_process";
import { logger } from "../utils/logger.js";

export class CloudflareTunnel {
  private process: ChildProcess | null = null;
  private _url: string | null = null;

  get url(): string | null {
    return this._url;
  }

  async start(port: number): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const args = [
        "tunnel",
        "--url",
        `http://127.0.0.1:${port}`,
      ];

      this.process = spawn("cloudflared", args, {
        stdio: ["ignore", "pipe", "pipe"],
      });

      const timeout = setTimeout(() => {
        reject(new Error("Tunnel startup timed out after 30s"));
      }, 30000);

      const handleOutput = (data: Buffer) => {
        const line = data.toString();

        // cloudflared outputs the tunnel URL to stderr
        const match = line.match(
          /https:\/\/[a-z0-9-]+\.trycloudflare\.com/
        );
        if (match) {
          clearTimeout(timeout);
          this._url = match[0];
          logger.debug({ url: this._url }, "Cloudflare tunnel ready");
          resolve(this._url);
        }
      };

      this.process.stdout?.on("data", handleOutput);
      this.process.stderr?.on("data", handleOutput);

      this.process.on("error", (err) => {
        clearTimeout(timeout);
        logger.error({ err }, "Failed to start cloudflared");
        reject(err);
      });

      this.process.on("exit", (code) => {
        if (code !== null && code !== 0) {
          logger.warn({ code }, "cloudflared exited");
        }
        this._url = null;
      });
    });
  }

  stop(): void {
    if (this.process) {
      this.process.kill("SIGTERM");
      this.process = null;
      this._url = null;
    }
  }
}
