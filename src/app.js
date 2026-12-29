
import express from "express";
import swaggerUi from "swagger-ui-express";

import { swaggerSpec } from "./config/swagger.js";
import { prisma } from "./config/prisma.js";
import { redisClient } from "./config/redis.js";
import { logger } from "./config/logger.js";

import { requestLogger } from "./middlewares/requestLogger.js";
import {
  securityHeaders,
  corsMiddleware,
  apiRateLimiter,
} from "./middlewares/security.js";
import { notFound } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";

import organizationRoutes from "./modules/organizations/organizations.routes.js";
import cityRoutes from "./modules/cities/cities.routes.js";
import organizationCityRoutes from "./modules/organization-cities/organization-cities.routes.js";
import storeRoutes from "./modules/stores/stores.routes.js";
import serviceZoneRoutes from "./modules/service-zones/service-zones.routes.js";
import productRoutes from "./modules/products/products.routes.js";
import inventoryRoutes from "./modules/inventory/inventory.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import cookieParser from "cookie-parser";

const app = express();

// Application lifecycle state
app.locals.isShuttingDown = false;

// Global middleware
app.use(requestLogger);
app.use(securityHeaders);
app.use(corsMiddleware);



app.use("/api", apiRateLimiter);

// Swagger documentation
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec)
);

// API routes
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/organizations", organizationRoutes);
app.use("/api/v1/cities", cityRoutes);
app.use("/api/v1/organizations", organizationCityRoutes);
app.use("/api/v1/stores", storeRoutes);
app.use("/api/v1/service-zones", serviceZoneRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/inventory", inventoryRoutes);
app.use("/api/v1/orders", orderRoutes);

// Root route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Dark Store Control Tower API is running",
  });
});

// Liveness check: API server is running
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is healthy",
    timestamp: new Date().toISOString(),
  });
});

// Readiness check: PostgreSQL and Redis are available
app.get("/api/v1/health/ready", async (req, res) => {
  // Reject readiness immediately during shutdown.
  if (app.locals.isShuttingDown) {
    return res.status(503).json({
      success: false,
      message: "Service is shutting down",
      checks: {
        postgres: "unknown",
        redis: "unknown",
      },
      timestamp: new Date().toISOString(),
    });
  }

  const results = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redisClient.ping(),
  ]);

  const postgresReady = results[0].status === "fulfilled";
  const redisReady = results[1].status === "fulfilled";

  const checks = {
    postgres: postgresReady ? "ok" : "unavailable",
    redis: redisReady ? "ok" : "unavailable",
  };

  const isReady = postgresReady && redisReady;

  if (!isReady) {
    logger.error(
      { checks, requestId: req.id },
      "Service readiness check failed"
    );
  }

  return res.status(isReady ? 200 : 503).json({
    success: isReady,
    message: isReady
      ? "Service is ready"
      : "Service dependencies are not ready",
    checks,
    timestamp: new Date().toISOString(),
  });
});

// 404 and centralized error handling
app.use(notFound);
app.use(errorHandler);

export default app;
