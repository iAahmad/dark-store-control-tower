
import { z } from "zod";

const coordinateSchema = z
  .array(z.number().finite())
  .length(2, "Each coordinate must contain exactly longitude and latitude")
  .refine(
    ([longitude, latitude]) =>
      longitude >= -180 &&
      longitude <= 180 &&
      latitude >= -90 &&
      latitude <= 90,
    "Invalid longitude or latitude"
  );

const linearRingSchema = z
  .array(coordinateSchema)
  .min(4, "A polygon ring must contain at least 4 positions")
  .refine(
    (coordinates) => {
      const first = coordinates[0];
      const last = coordinates[coordinates.length - 1];

      return (
        first[0] === last[0] &&
        first[1] === last[1]
      );
    },
    "Polygon ring must be closed"
  );

export const createServiceZoneSchema = z.object({
  storeId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),

  boundary: z.object({
    type: z.literal("Polygon"),
    coordinates: z
      .array(linearRingSchema)
      .min(1, "Polygon must contain at least one ring"),
  }),
});

export const serviceZoneIdSchema = z.object({
  id: z.string().uuid("Invalid service zone ID"),
});

export const checkServiceabilitySchema = z.object({
  latitude: z.coerce.number().finite().min(-90).max(90),
  longitude: z.coerce.number().finite().min(-180).max(180),
});
