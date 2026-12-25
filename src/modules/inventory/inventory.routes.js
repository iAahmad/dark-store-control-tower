
import { Router } from "express";

import * as inventoryController from "./inventory.controller.js";

import {
  createInventorySchema,
  updateInventorySchema,
  storeInventorySchema,
  stockReservationSchema,
} from "./inventory.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  validateUuidParam,
  validateParams,
} from "../../middlewares/validateParams.js";

const router = Router();

router
  .route("/")
  .post(
    validateRequest(createInventorySchema),
    inventoryController.createInventoryController
  );

router.get(
  "/store/:storeId",
  validateParams(storeInventorySchema),
  inventoryController.getStoreInventoryController
);

router.post(
  "/:id/reserve",
  validateUuidParam,
  validateRequest(stockReservationSchema),
  inventoryController.reserveStockController
);

router.post(
  "/:id/release",
  validateUuidParam,
  validateRequest(stockReservationSchema),
  inventoryController.releaseStockController
);

router
  .route("/:id")
  .get(
    validateUuidParam,
    inventoryController.getInventoryController
  )
  .patch(
    validateUuidParam,
    validateRequest(updateInventorySchema),
    inventoryController.updateInventoryController
  );

export default router;
