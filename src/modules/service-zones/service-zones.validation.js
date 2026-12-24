import { z } from "zod";


const coordinateSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);

const linearRingSchema = z
  .array(coordinateSchema)
  .min(4, "A polygon ring must contain at least 4 positions")
  .refine(
    (coordinates) => {
      const first = coordinates[0];
      const last = coordinates[coordinates.length - 1];

      return first[0] === last[0] && first[1] === last[1];
    },
    "Polygon ring must be closed"
  );

const polygonSchema = z.object({
  type: z.literal("Polygon"),
  coordinates: z.array(linearRingSchema).min(1),
});

export const createServiceZoneSchema = z.object({
  storeId: z.string().uuid("Invalid store ID"),

  name: z.string().trim().min(2).max(120),

  boundary: polygonSchema,
});