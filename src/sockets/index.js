
import { Server } from "socket.io";

import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { prisma } from "../config/prisma.js";
import { verifyAccessToken } from "../modules/auth/auth.token.js";

const allowedRoles = ["OWNER", "ADMIN", "MANAGER", "STAFF"];

let io;

const authenticateSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string" || !token.trim()) {
      return next(new Error("Authentication required"));
    }

    const payload = await verifyAccessToken(token);

    if (
      typeof payload.sub !== "string" ||
      typeof payload.organizationId !== "string" ||
      !allowedRoles.includes(payload.role)
    ) {
      return next(new Error("Invalid access token"));
    }

    const user = await prisma.user.findUnique({
      where: {
        id: payload.sub,
      },
      select: {
        id: true,
        organizationId: true,
        name: true,
        email: true,
        role: true,
        status: true,
        organization: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

    if (
      !user ||
      user.status !== "ACTIVE" ||
      user.organization?.status !== "ACTIVE" ||
      user.organizationId !== payload.organizationId ||
      user.role !== payload.role
    ) {
      return next(new Error("Invalid or inactive account"));
    }

    socket.data.user = {
      id: user.id,
      organizationId: user.organizationId,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch {
  logger.warn(
    { socketId: socket.id },
    "Socket authentication failed"
  );

  next(new Error("Invalid or expired access token"));
}
};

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

  io.use(authenticateSocket);

  io.on("connection", async (socket) => {
    const user = socket.data.user;

    const organizationRoom = `organization:${user.organizationId}`;

    await socket.join(organizationRoom);

    logger.info(
      {
        socketId: socket.id,
        userId: user.id,
        organizationId: user.organizationId,
        role: user.role,
      },
      "Authenticated client connected"
    );

    socket.on("disconnect", (reason) => {
      logger.info(
        {
          socketId: socket.id,
          userId: user.id,
          organizationId: user.organizationId,
          reason,
        },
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

export const emitToOrganization = (
  organizationId,
  event,
  payload
) => {
  if (!io) {
    logger.warn(
      { organizationId, event },
      "Socket.IO is not initialized. Event skipped."
    );

    return;
  }

  io.to(`organization:${organizationId}`).emit(event, payload);
};

export const closeSocket = async () => {
  if (!io) {
    return;
  }

  const socketServer = io;

  io = undefined;

  await new Promise((resolve) => {
  socketServer.close(() => {
    resolve();
  });
});

  logger.info("Socket.IO server closed");
};
