import { Router } from "express";
import * as organizationController from "./organizations.controller.js";

import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from "./organizations.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateUuidParam } from "../../middlewares/validateParams.js";

const router = Router();

// Organization collection routes
router
  .route("/")
  .post(
    validateRequest(createOrganizationSchema),
    organizationController.createOrganization
  )
  .get(organizationController.getOrganizations);

// Organization resource routes
router
  .route("/:id")
  .get(
    validateUuidParam,
    organizationController.getOrganizationById
  )
  .patch(
    validateUuidParam,
    validateRequest(updateOrganizationSchema),
    organizationController.updateOrganization
  )
  .delete(
    validateUuidParam,
    organizationController.deactivateOrganization
  );

export default router;