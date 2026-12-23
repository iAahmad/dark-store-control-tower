
import { z } from "zod";

export const createStoreSchema = z.object({
  organizationCityId: z.string().uuid("Invalid organization-city ID"),

  name: z.string().trim().min(2).max(120),

  code: z.string().trim().min(2).max(50),

  address: z.string().trim().min(5).max(255),

  latitude: z.number().min(-90).max(90),

  longitude: z.number().min(-180).max(180),
});

export const updateStoreSchema = z.object({
  organizationCityId: z.string().uuid().optional(),

  name: z.string().trim().min(2).max(120).optional(),

  code: z.string().trim().min(2).max(50).optional(),

  address: z.string().trim().min(5).max(255).optional(),

  latitude: z.number().min(-90).max(90).optional(),

  longitude: z.number().min(-180).max(180).optional(),

  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
);
