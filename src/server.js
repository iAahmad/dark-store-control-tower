
import { createServer } from "node:http";

import app from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import {
  connectDatabase,
  disconnectDatabase,
} from "./config/prisma.js";
import {
  connectRedis,
  disconnectRedis,
} from "./config/redis.js";
import {
  initializeSocket,
  closeSocket,
} from "./sockets/index.js";

const httpServer = createServer(app);

let isShuttingDown = false;

const startServer = async () => {
  try {
    await connectDatabase();
    logger.info("PostgreSQL connected");

    await connectRedis();
    logger.info("Redis connected");

    initializeSocket(httpServer);

    await new Promise((resolve, reject) => {
      httpServer.once("error", reject);

      httpServer.listen(env.PORT, () => {
        httpServer.removeListener("error", reject);
        resolve();
      });
    });

    logger.info(
      { port: env.PORT },
      "Dark Store Control Tower API started"
    );
  } catch (error) {
    logger.fatal({ err: error }, "Server startup failed");

    await closeSocket().catch(() => {});
    await disconnectRedis().catch(() => {});
    await disconnectDatabase().catch(() => {});

    process.exitCode = 1;
  }
};

const shutdown = async (signal) => {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  logger.info({ signal }, "Server shutdown started");

  try {
    await closeSocket();

    if (httpServer.listening) {
      await new Promise((resolve, reject) => {
        httpServer.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    await disconnectRedis();
    await disconnectDatabase();

    logger.info("Server shutdown completed");
  } catch (error) {
    logger.error({ err: error }, "Error during server shutdown");
    process.exitCode = 1;
  }
};

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

startServer();
