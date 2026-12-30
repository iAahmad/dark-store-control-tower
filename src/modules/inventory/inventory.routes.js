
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

import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router
  .route("/")
  .post(
    authorize("OWNER", "ADMIN", "MANAGER"),
    validateRequest(createInventorySchema),
    inventoryController.createInventoryController
  );

router.get(
  "/store/:storeId",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateParams(storeInventorySchema),
  inventoryController.getStoreInventoryController
);

router.post(
  "/:id/reserve",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateUuidParam,
  validateRequest(stockReservationSchema),
  inventoryController.reserveStockController
);

router.post(
  "/:id/release",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateUuidParam,
  validateRequest(stockReservationSchema),
  inventoryController.releaseStockController
);

router
  .route("/:id")
  .get(
    authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
    validateUuidParam,
    inventoryController.getInventoryController
  )
  .patch(
    authorize("OWNER", "ADMIN", "MANAGER"),
    validateUuidParam,
    validateRequest(updateInventorySchema),
    inventoryController.updateInventoryController
  );

export default router;
