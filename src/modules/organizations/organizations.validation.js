
import { z } from "zod";

export const createOrganizationSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must contain at least 2 characters")
    .max(120, "Organization name cannot exceed 120 characters"),

  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Slug must contain at least 2 characters")
    .max(80, "Slug cannot exceed 80 characters")
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug can contain lowercase letters, numbers and hyphens"
    ),
});

export const updateOrganizationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .optional(),

    status: z
      .enum(["ACTIVE", "INACTIVE"])
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required"
  );
