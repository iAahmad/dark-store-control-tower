
import { z } from "zod";


export const createInventorySchema = z.object({
  storeId: z.string().uuid("Invalid store ID"),

  productId: z.string().uuid("Invalid product ID"),

  onHand: z.coerce
    .number()
    .int("Stock quantity must be an integer")
    .min(0, "Stock cannot be negative"),

  lowStockThreshold: z.coerce
    .number()
    .int("Threshold must be an integer")
    .min(0, "Threshold cannot be negative")
    .default(10),
});

export const updateInventorySchema = z.object({
  onHand: z.coerce
    .number()
    .int("Stock quantity must be an integer")
    .min(0, "Stock cannot be negative"),

  lowStockThreshold: z.coerce
    .number()
    .int("Threshold must be an integer")
    .min(0, "Threshold cannot be negative")
    .optional(),
});


export const inventoryIdSchema = z.object({
  id: z.string().uuid("Invalid inventory ID"),
});


export const storeInventorySchema = z.object({
  storeId: z.string().uuid("Invalid store ID"),
});
export const stockReservationSchema = z.object({
  quantity: z.coerce
    .number()
    .int("Quantity must be an integer")
    .min(1, "Quantity must be at least 1"),
});
