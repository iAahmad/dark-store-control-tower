import { z } from "zod";

export const createCitySchema = z.object({
  name: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  country: z.string().trim().min(2).max(80).optional(),
});

export const updateCitySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  state: z.string().trim().min(2).max(100).optional(),
  country: z.string().trim().min(2).max(80).optional(),
}).refine(
  (data) => Object.keys(data).length > 0,
  "At least one field is required"
);