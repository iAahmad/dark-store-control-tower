
import { z } from "zod";
import AppError from "../utils/AppError.js";

const uuidParamsSchema = z.object({
  id: z.string().uuid("Invalid UUID format"),
});

export const validateUuidParam = (req, res, next) => {
  const result = uuidParamsSchema.safeParse(req.params);

  if (!result.success) {
    return next(
      new AppError(
        result.error.issues.map((issue) => issue.message).join(", "),
        400
      )
    );
  }

  next();
};

export const validateParams = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      return next(
        new AppError(
          result.error.issues.map((issue) => issue.message).join(", "),
          400
        )
      );
    }

    next();
  };
};
