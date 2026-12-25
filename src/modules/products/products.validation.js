
import { z } from "zod";

export const createProductSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID"),

  sku: z.string().trim().min(2).max(80),

  name: z.string().trim().min(2).max(180),

  description: z.string().trim().optional(),

  brand: z.string().trim().max(100).optional(),

  unit: z.string().trim().min(1).max(20).default("PCS"),

  price: z.coerce.number().min(0),

  mrp: z.coerce.number().min(0),
}).refine(
  (data) => data.price <= data.mrp,
  {
    message: "Price cannot be greater than MRP",
    path: ["price"],
  }
);

export const updateProductSchema = z.object({
  sku: z.string().trim().min(2).max(80).optional(),

  name: z.string().trim().min(2).max(180).optional(),

  description: z.string().trim().optional(),

  brand: z.string().trim().max(100).optional(),

  unit: z.string().trim().min(1).max(20).optional(),

  price: z.coerce.number().min(0).optional(),

  mrp: z.coerce.number().min(0).optional(),

  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
})
.refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
)
.refine(
  (data) =>
    data.price === undefined ||
    data.mrp === undefined ||
    data.price <= data.mrp,
  {
    message: "Price cannot be greater than MRP",
    path: ["price"],
  }
);
