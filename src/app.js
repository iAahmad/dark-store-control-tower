
import express from "express";
import swaggerUi from "swagger-ui-express";

import { swaggerSpec } from "./config/swagger.js";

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

const app = express();

app.use(requestLogger);
app.use(securityHeaders);
app.use(corsMiddleware);

app.use(express.json({ limit: "1mb" }));

app.use("/api", apiRateLimiter);

app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec)
);

app.use("/api/v1/organizations", organizationRoutes);
app.use("/api/v1/cities", cityRoutes);
app.use("/api/v1/organizations", organizationCityRoutes);
app.use("/api/v1/stores", storeRoutes);
app.use("/api/v1/service-zones", serviceZoneRoutes);
app.use("/api/v1/products", productRoutes);
app.use("/api/v1/inventory", inventoryRoutes);
app.use("/api/v1/orders", orderRoutes);


app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Dark Store Control Tower API is running",
  });
});

app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is healthy",
    timestamp: new Date().toISOString(),
  });
});

app.use(notFound);
app.use(errorHandler);

export default app;
