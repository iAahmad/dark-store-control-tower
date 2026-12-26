
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export const errorHandler = (err, req, res, next) => {
  const statusCode =
    Number.isInteger(err.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;

  const response = {
    success: false,
    message:
      statusCode === 500 && !err.isOperational
        ? "Internal Server Error"
        : err.message,
    statusCode,
    requestId: req.id,
  };

  logger.error(
    {
      err,
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
    },
    "Request failed"
  );

  if (env.NODE_ENV !== "production") {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
};
