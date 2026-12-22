
import { z } from "zod";

export const organizationCityParamsSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID format"),
});

export const organizationCityDeleteParamsSchema = z.object({
  organizationId: z.string().uuid("Invalid organization ID format"),
  cityId: z.string().uuid("Invalid city ID format"),
});

export const assignCitySchema = z.object({
  cityId: z.string().uuid("Invalid city ID format"),
});
