
import { Router } from "express";

import * as storeController from "./stores.controller.js";

import {
  createStoreSchema,
  updateStoreSchema,
} from "./stores.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateUuidParam } from "../../middlewares/validateParams.js";

const router = Router();

// CREATE + GET ALL
router
  .route("/")
  .post(
    validateRequest(createStoreSchema),
    storeController.createStore
  )
  .get(storeController.getStores);

// GET BY ID + UPDATE + DEACTIVATE
router
  .route("/:id")
  .get(
    validateUuidParam,
    storeController.getStoreById
  )
  .patch(
    validateUuidParam,
    validateRequest(updateStoreSchema),
    storeController.updateStore
  )
  .delete(
    validateUuidParam,
    storeController.deactivateStore
  );

export default router;
