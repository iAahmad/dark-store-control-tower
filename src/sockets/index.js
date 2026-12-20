
import { Server } from "socket.io";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

let io;

export const initializeSocket = (httpServer) => {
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
  io = undefined;

  await new Promise((resolve) => {
    socketServer.close(resolve);
  });

  logger.info("Socket.IO server closed");
};
