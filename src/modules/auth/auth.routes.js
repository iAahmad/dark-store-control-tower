
import { Router } from "express";

import * as authController from "./auth.controller.js";
import {
  registerSchema,
  loginSchema,
} from "./auth.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";

const router = Router();

router.post(
  "/register",
  validateRequest(registerSchema),
  authController.register
);

router.post(
  "/login",
  validateRequest(loginSchema),
  authController.login
);

router.post(
  "/refresh",
  authController.refresh
);

router.post(
  "/logout",
  authController.logout
);

export default router;
