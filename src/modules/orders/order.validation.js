
import { z } from "zod";

const uuidSchema = z.string().uuid();

const orderStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "ALLOCATED",
  "PACKING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export const createOrderSchema = z.object({
  organizationId: uuidSchema,

  customerName: z.string().trim().min(2).max(100),

  customerPhone: z.string().trim().min(10).max(20),

  deliveryAddress: z.string().trim().min(5).max(500),

  deliveryLatitude: z.number().min(-90).max(90),

  deliveryLongitude: z.number().min(-180).max(180),

  deliveryFee: z.number().min(0).default(0),

  discount: z.number().min(0).default(0),

  items: z.array(
    z.object({
      productId: uuidSchema,
      quantity: z.number().int().positive(),
    })
  ).min(1).max(50),

}).superRefine((data, ctx) => {
  const productIds = data.items.map(
    (item) => item.productId
  );

  if (new Set(productIds).size !== productIds.length) {
    ctx.addIssue({
      code: "custom",
      path: ["items"],
      message: "Duplicate products are not allowed in an order",
    });
  }
});

export const orderIdSchema = z.object({
  id: uuidSchema,
});

export const updateOrderStatusSchema = z.object({
  status: orderStatusSchema.exclude([
    "PENDING",
    "CANCELLED",
  ]),

  note: z.string().trim().max(500).optional(),
});

export const cancelOrderSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const orderQuerySchema = z.object({
  organizationId: uuidSchema.optional(),

  storeId: uuidSchema.optional(),

  status: orderStatusSchema.optional(),

  page: z.coerce.number().int().positive().default(1),

  limit: z.coerce.number().int().positive().max(100).default(20),
});
