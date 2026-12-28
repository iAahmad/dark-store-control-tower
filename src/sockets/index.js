
import { Server } from "socket.io";

import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

let io;

export const initializeSocket = (httpServer) => {
  if (io) {
    throw new Error("Socket.IO is already initialized");
  }

  io = new Server(httpServer, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    logger.info(
      { socketId: socket.id },
      "Client connected"
    );

    socket.on("disconnect", (reason) => {
      logger.info(
        { socketId: socket.id, reason },
        "Client disconnected"
      );
    });
  });

  logger.info("Socket.IO initialized");

  return io;
};

export const getIO = () => {
  if (!io) {
    throw new Error("Socket.IO has not been initialized");
  }

  return io;
};

export const closeSocket = async () => {
  if (!io) {
    return;
  }

  const socketServer = io;

  // Prevent further access through getIO().
  io = undefined;

  await new Promise((resolve, reject) => {
    socketServer.close((error) => {
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    });
  });

  logger.info("Socket.IO server closed");
};
