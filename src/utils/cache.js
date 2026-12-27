
import { redisClient } from "../config/redis.js";
import { logger } from "../config/logger.js";

export const getCache = async (key) => {
  if (!redisClient.isReady) {
    return null;
  }

  try {
    const cachedData = await redisClient.get(key);

    if (cachedData === null) {
      return null;
    }

    return JSON.parse(cachedData);
  } catch (error) {
    logger.warn(
      { err: error, key },
      "Redis cache read failed"
    );

    return null;
  }
};

export const setCache = async (key, value, ttlSeconds = 60) => {
  if (!redisClient.isReady) {
    return false;
  }

  try {
    await redisClient.set(key, JSON.stringify(value), {
      EX: ttlSeconds,
    });

    return true;
  } catch (error) {
    logger.warn(
      { err: error, key },
      "Redis cache write failed"
    );

    return false;
  }
};

export const deleteCache = async (...keys) => {
  if (!redisClient.isReady || keys.length === 0) {
    return false;
  }

  try {
    await redisClient.del(keys);
    return true;
  } catch (error) {
    logger.warn(
      { err: error, keys },
      "Redis cache deletion failed"
    );

    return false;
  }
};
