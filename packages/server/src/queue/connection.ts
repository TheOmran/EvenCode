import { Redis } from "ioredis";
import { logger } from "../utils/logger.js";

let connection: Redis | null = null;

export function getRedisConnection(redisUrl: string): Redis {
  if (!connection) {
    connection = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
    });

    connection.on("error", (err: Error) => {
      logger.error({ err }, "Redis connection error");
    });

    connection.on("connect", () => {
      logger.debug("Redis connected");
    });
  }
  return connection;
}

export async function closeRedisConnection(): Promise<void> {
  if (connection) {
    await connection.quit();
    connection = null;
  }
}
