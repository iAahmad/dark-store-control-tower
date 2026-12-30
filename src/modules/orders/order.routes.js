/**
 * @openapi
 * /orders/{id}/cancel:
 *   post:
 *     summary: Cancel an order
 *     description: Cancels an order and releases its reserved inventory.
 *     tags:
 *       - Orders
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique order ID
 *
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               note:
 *                 type: string
 *                 maxLength: 500
 *                 example: Customer requested cancellation
 *
 *     responses:
 *       200:
 *         description: Order cancelled successfully and inventory released
 *
 *       400:
 *         description: Invalid order ID or request data
 *
 *       404:
 *         description: Order not found
 *
 *       409:
 *         description: Order cannot be cancelled in its current status
 */

/**
 * @openapi
 * /orders/{id}/status:
 *   patch:
 *     summary: Update order status
 *     description: Updates an order status after validating the allowed status transition.
 *     tags:
 *       - Orders
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique order ID
 *
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum:
 *                   - CONFIRMED
 *                   - ALLOCATED
 *                   - PACKING
 *                   - READY_FOR_PICKUP
 *                   - OUT_FOR_DELIVERY
 *                   - DELIVERED
 *                 example: CONFIRMED
 *               note:
 *                 type: string
 *                 maxLength: 500
 *                 example: Order confirmed by store
 *
 *     responses:
 *       200:
 *         description: Order status updated successfully
 *
 *       400:
 *         description: Invalid order ID or request data
 *
 *       404:
 *         description: Order not found
 *
 *       409:
 *         description: Invalid order status transition
 */


/**
 * @openapi
 * /orders/{id}:
 *   get:
 *     summary: Get order by ID
 *     description: Retrieves a single order with its items and store details.
 *     tags:
 *       - Orders
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique order ID
 *
 *     responses:
 *       200:
 *         description: Order retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   $ref: '#/components/schemas/Order'
 *
 *       400:
 *         description: Invalid order ID
 *
 *       404:
 *         description: Order not found
 */


/**
 * @openapi
 * /orders/{id}/history:
 *   get:
 *     summary: Get order status history
 *     description: Retrieves the complete status change history of an order in chronological order.
 *     tags:
 *       - Orders
 *
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Unique order ID
 *
 *     responses:
 *       200:
 *         description: Order history retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         format: uuid
 *                       orderId:
 *                         type: string
 *                         format: uuid
 *                       fromStatus:
 *                         type: string
 *                         nullable: true
 *                         example: PENDING
 *                       toStatus:
 *                         type: string
 *                         example: CONFIRMED
 *                       note:
 *                         type: string
 *                         nullable: true
 *                       changedBy:
 *                         type: string
 *                         nullable: true
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *
 *       400:
 *         description: Invalid order ID
 *
 *       404:
 *         description: Order not found
 */


/**
 * @openapi
 * /orders:
 *   get:
 *     summary: Get all orders
 *     description: Retrieves orders with optional filters and pagination.
 *     tags:
 *       - Orders
 *
 *     parameters:
 *       - in: query
 *         name: organizationId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter orders by organization ID
 *
 *       - in: query
 *         name: storeId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Filter orders by store ID
 *
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum:
 *             - PENDING
 *             - CONFIRMED
 *             - ALLOCATED
 *             - PACKING
 *             - READY_FOR_PICKUP
 *             - OUT_FOR_DELIVERY
 *             - DELIVERED
 *             - CANCELLED
 *         description: Filter orders by status
 *
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Number of orders per page
 *
 *     responses:
 *       200:
 *         description: Orders retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Order'
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                       example: 1
 *                     limit:
 *                       type: integer
 *                       example: 20
 *                     total:
 *                       type: integer
 *                       example: 45
 *                     totalPages:
 *                       type: integer
 *                       example: 3
 *
 *       400:
 *         description: Invalid query parameters
 */





import { Router } from "express";

import {
  createOrderController,
  getOrderController,
  getOrdersController,
  updateOrderStatusController,
  cancelOrderController,
  getOrderHistoryController,
} from "./order.controller.js";

import {
  createOrderSchema,
  orderIdSchema,
  updateOrderStatusSchema,
  cancelOrderSchema,
  orderQuerySchema,
} from "./order.validation.js";

import { validateRequest } from "../../middlewares/validateRequest.js";
import { validateParams } from "../../middlewares/validateParams.js";
import { validateQuery } from "../../middlewares/validateQuery.js";

import { authenticate } from "../../middlewares/authenticate.js";
import { authorize } from "../../middlewares/authorize.js";

const router = Router();

// All order routes require authentication
router.use(authenticate);

// Create order
router.post(
  "/",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateRequest(createOrderSchema),
  createOrderController
);

// Get all orders
router.get(
  "/",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateQuery(orderQuerySchema),
  getOrdersController
);

// Update order status
router.patch(
  "/:id/status",
  authorize("OWNER", "ADMIN", "MANAGER"),
  validateParams(orderIdSchema),
  validateRequest(updateOrderStatusSchema),
  updateOrderStatusController
);

// Cancel order
router.post(
  "/:id/cancel",
  authorize("OWNER", "ADMIN", "MANAGER"),
  validateParams(orderIdSchema),
  validateRequest(cancelOrderSchema),
  cancelOrderController
);

// Get order status history
router.get(
  "/:id/history",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateParams(orderIdSchema),
  getOrderHistoryController
);

// Get order by ID
router.get(
  "/:id",
  authorize("OWNER", "ADMIN", "MANAGER", "STAFF"),
  validateParams(orderIdSchema),
  getOrderController
);

export default router;
