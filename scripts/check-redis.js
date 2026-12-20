import "dotenv/config";
import { redisClient, connectRedis, disconnectRedis } from "../src/config/redis.js";

try {
  await connectRedis();

  await redisClient.set("dark-store-test", "Redis is working");

  const result = await redisClient.get("dark-store-test");

  console.log("Redis test result:", result);
} catch (error) {
  console.error("Redis connection failed:", error.message);
  process.exitCode = 1;
} finally {
  await disconnectRedis();
}
