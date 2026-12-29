
import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  PORT: z.coerce.number().int().positive().default(5000),

  FRONTEND_URL: z
    .string()
    .url()
    .default("http://localhost:5173"),

  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .optional(),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),

  ACCESS_TOKEN_SECRET: z
    .string()
    .regex(/^[a-fA-F0-9]{64,}$/, "ACCESS_TOKEN_SECRET must be at least 32 bytes in hexadecimal"),

  ACCESS_TOKEN_TTL: z.string().default("15m"),

  REFRESH_TOKEN_TTL_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .max(90)
    .default(30),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

const config = parsedEnv.data;

export const env = {
  ...config,
  LOG_LEVEL:
    config.LOG_LEVEL ??
    (config.NODE_ENV === "production"
      ? "info"
      : config.NODE_ENV === "test"
        ? "silent"
        : "debug"),
};
