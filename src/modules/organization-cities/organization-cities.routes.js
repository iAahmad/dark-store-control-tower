
import { Router } from "express";
import * as controller from "./organization-cities.controller.js";

import {
  assignCitySchema,
  organizationCityParamsSchema,
  organizationCityDeleteParamsSchema,
} from "./organization-cities.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateParams } from "../../middlewares/validateParams.js";

const router = Router();

router.post(
  "/:organizationId/cities",
  validateParams(organizationCityParamsSchema),
  validateRequest(assignCitySchema),
  controller.assignCity
);

router.get(
  "/:organizationId/cities",
  validateParams(organizationCityParamsSchema),
  controller.getOrganizationCities
);

router.delete(
  "/:organizationId/cities/:cityId",
  validateParams(organizationCityDeleteParamsSchema),
  controller.removeCity
);

export default router;
