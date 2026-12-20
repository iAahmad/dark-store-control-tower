
import { createClient } from "redis";
import { env } from "./env.js";
import { logger } from "./logger.js";

export const redisClient = createClient({
  url: env.REDIS_URL,
});

redisClient.on("error", (error) => {
  logger.error({ err: error }, "Redis connection error");
});

export const connectRedis = async () => {
  if (redisClient.isOpen) {
    return;
  }

  await redisClient.connect();
  logger.info("Redis connected successfully");
};

export const disconnectRedis = async () => {
  if (!redisClient.isOpen) {
    return;
  }

  await redisClient.quit();
  logger.info("Redis disconnected");
};
