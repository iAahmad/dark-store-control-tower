
import { Router } from "express";

import * as productController from "./products.controller.js";

import {
  createProductSchema,
  updateProductSchema,
} from "./products.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateUuidParam } from "../../middlewares/validateParams.js";

const router = Router();

router
  .route("/")
  .post(
    validateRequest(createProductSchema),
    productController.createProduct
  )
  .get(productController.getProducts);

router
  .route("/:id")
  .get(
    validateUuidParam,
    productController.getProductById
  )
  .patch(
    validateUuidParam,
    validateRequest(updateProductSchema),
    productController.updateProduct
  )
  .delete(
    validateUuidParam,
    productController.deactivateProduct
  );

export default router;
