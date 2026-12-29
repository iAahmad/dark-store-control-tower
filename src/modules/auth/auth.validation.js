
import { z } from "zod";

export const registerSchema = z
  .object({
    organizationName: z
      .string()
      .trim()
      .min(2, "Organization name must be at least 2 characters")
      .max(120, "Organization name cannot exceed 120 characters"),

    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(120, "Name cannot exceed 120 characters"),

    email: z
      .string()
      .trim()
      .email("Please provide a valid email")
      .max(255)
      .transform((value) => value.toLowerCase()),

    password: z
      .string()
      .min(12, "Password must be at least 12 characters")
      .max(128, "Password cannot exceed 128 characters")
      .regex(/[a-z]/, "Password must contain a lowercase letter")
      .regex(/[A-Z]/, "Password must contain an uppercase letter")
      .regex(/[0-9]/, "Password must contain a number")
      .regex(/[^A-Za-z0-9]/, "Password must contain a special character"),
  })
  .strict();


  export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please provide a valid email")
      .max(255)
      .transform((value) => value.toLowerCase()),

    password: z
      .string()
      .min(1, "Password is required")
      .max(128, "Invalid email or password"),
  })
  .strict();