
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

const SHUTDOWN_TIMEOUT_MS = 25_000;

let isShuttingDown = false;
let isSocketInitialized = false;
let isServerStarted = false;

const closeHttpServer = async () => {
  if (!httpServer.listening) {
    return;
  }

  await new Promise((resolve, reject) => {
    httpServer.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });

    // Close idle keep-alive connections.
    httpServer.closeIdleConnections?.();
  });
};

const closeResources = async () => {
  const errors = [];

  // Close Socket.IO and its underlying HTTP server.
  if (isSocketInitialized) {
    try {
      await closeSocket();
      isSocketInitialized = false;
      isServerStarted = false;
    } catch (error) {
      errors.push(error);
      logger.error(
        { err: error },
        "Socket.IO shutdown failed"
      );
    }
  } else if (isServerStarted) {
    try {
      await closeHttpServer();
      isServerStarted = false;
    } catch (error) {
      errors.push(error);
      logger.error(
        { err: error },
        "HTTP server shutdown failed"
      );
    }
  }

  // Close Redis connection.
  try {
    await disconnectRedis();
  } catch (error) {
    errors.push(error);
    logger.error(
      { err: error },
      "Redis shutdown failed"
    );
  }

  // Close PostgreSQL connection.
  try {
    await disconnectDatabase();
  } catch (error) {
    errors.push(error);
    logger.error(
      { err: error },
      "PostgreSQL shutdown failed"
    );
  }

  return errors;
};

const startServer = async () => {
  try {
    // Connect PostgreSQL.
    await connectDatabase();
    logger.info("PostgreSQL connected");

    // Connect Redis.
    await connectRedis();
    logger.info("Redis connected");

    // Initialize Socket.IO.
    initializeSocket(httpServer);
    isSocketInitialized = true;

    // Start HTTP server.
    await new Promise((resolve, reject) => {
      const onError = (error) => {
        httpServer.removeListener("listening", onListening);
        reject(error);
      };

      const onListening = () => {
        httpServer.removeListener("error", onError);
        resolve();
      };

      httpServer.once("error", onError);
      httpServer.once("listening", onListening);

      httpServer.listen(env.PORT);
    });

    isServerStarted = true;

    logger.info(
      { port: env.PORT },
      "Dark Store Control Tower API started"
    );
  } catch (error) {
    logger.fatal(
      { err: error },
      "Server startup failed"
    );

    app.locals.isShuttingDown = true;

    const cleanupErrors = await closeResources();

    if (cleanupErrors.length > 0) {
      logger.error(
        { cleanupErrors },
        "Some resources could not be closed after startup failure"
      );
    }

    process.exitCode = 1;
  }
};

const shutdown = async (signal) => {
  if (isShuttingDown) {
    logger.warn(
      { signal },
      "Shutdown already in progress. Forcing exit."
    );

    process.exit(1);
  }

  isShuttingDown = true;

  // Immediately mark the application as unready.
  app.locals.isShuttingDown = true;

  logger.info(
    { signal },
    "Graceful shutdown started"
  );

  const forceShutdownTimer = setTimeout(() => {
    logger.fatal(
      { timeoutMs: SHUTDOWN_TIMEOUT_MS },
      "Graceful shutdown timed out. Forcing exit."
    );

    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  try {
    const errors = await closeResources();

    if (errors.length > 0) {
      process.exitCode = 1;

      logger.error(
        { errorCount: errors.length },
        "Shutdown completed with errors"
      );
    } else {
      logger.info(
        "Graceful shutdown completed successfully"
      );
    }
  } catch (error) {
    logger.error(
      { err: error },
      "Unexpected error during shutdown"
    );

    process.exitCode = 1;
  } finally {
    clearTimeout(forceShutdownTimer);
  }
};

// Handle Docker shutdown and terminal interruption.
process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

// Start application.
startServer();
