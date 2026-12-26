
import { z } from "zod";

export const createServiceZoneSchema = z.object({
  storeId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),

  boundary: z.object({
    type: z.literal("Polygon"),
    coordinates: z.array(
      z.array(
        z.array(z.number())
      ).min(4)
    ).min(1),
  }),
});

export const serviceZoneIdSchema = z.object({
  id: z.string().uuid("Invalid service zone ID"),
});

export const checkServiceabilitySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});
