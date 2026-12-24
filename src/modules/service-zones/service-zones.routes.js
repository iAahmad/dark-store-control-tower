import { Router } from "express";

import * as serviceZoneController from "./service-zones.controller.js";

import {
  createServiceZoneSchema,
} from "./service-zones.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateUuidParam } from "../../middlewares/validateParams.js";

const router = Router();

// CREATE + GET ALL
router
  .route("/")
  .post(
    validateRequest(createServiceZoneSchema),
    serviceZoneController.createServiceZone
  )
  .get(serviceZoneController.getServiceZones);

// GET BY ID
router
  .route("/:id")
  .get(
    validateUuidParam,
    serviceZoneController.getServiceZoneById
  );

export default router;