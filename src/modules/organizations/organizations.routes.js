import { Router } from "express";
import * as organizationController from "./organizations.controller.js";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from "./organizations.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";

const router = Router();

router
  .route("/")
  .post(
    validateRequest(createOrganizationSchema),
    organizationController.createOrganization
  )
  .get(organizationController.getOrganizations);

router
  .route("/:id")
  .get(organizationController.getOrganizationById)
  .patch(
    validateRequest(updateOrganizationSchema),
    organizationController.updateOrganization
  )
  .delete(organizationController.deactivateOrganization);

export default router;