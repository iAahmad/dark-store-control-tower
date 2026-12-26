
import { Router } from "express";

import {
  createServiceZoneController,
  getServiceZonesController,
  getServiceZoneByIdController,
  checkServiceabilityController,
} from "./service-zones.controller.js";

import {
  createServiceZoneSchema,
  serviceZoneIdSchema,
  checkServiceabilitySchema,
} from "./service-zones.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateParams } from "../../middlewares/validateParams.js";
import { validateQuery } from "../../middlewares/validateQuery.js";

const router = Router();

// IMPORTANT: Specific route must be registered before /:id
router.get(
  "/check",
  validateQuery(checkServiceabilitySchema),
  checkServiceabilityController
);

// Create service zone
router.post(
  "/",
  validateRequest(createServiceZoneSchema),
  createServiceZoneController
);

// Get all service zones
router.get("/", getServiceZonesController);

// Get service zone by ID
router.get(
  "/:id",
  validateParams(serviceZoneIdSchema),
  getServiceZoneByIdController
);

export default router;
