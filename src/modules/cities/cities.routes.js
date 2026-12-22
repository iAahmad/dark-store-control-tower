
import { Router } from "express";

import * as cityController from "./cities.controller.js";

import {
  createCitySchema,
  updateCitySchema,
} from "./cities.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateUuidParam } from "../../middlewares/validateParams.js";

const router = Router();

// CREATE + GET ALL
router
  .route("/")
  .post(
    validateRequest(createCitySchema),
    cityController.createCity
  )
  .get(cityController.getCities);

// GET BY ID + UPDATE
router
  .route("/:id")
  .get(
    validateUuidParam,
    cityController.getCityById
  )
  .patch(
    validateUuidParam,
    validateRequest(updateCitySchema),
    cityController.updateCity
  );

export default router;
