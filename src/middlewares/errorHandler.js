
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export const errorHandler = (err, req, res, next) => {
  // Headers already sent: delegate to Express default handler.
  if (res.headersSent) {
    return next(err);
  }

  const isOperational = err.isOperational === true;

  const statusCode =
    isOperational &&
    Number.isInteger(err.statusCode) &&
    err.statusCode >= 400 &&
    err.statusCode <= 599
      ? err.statusCode
      : 500;

  const response = {
    success: false,
    message: isOperational
      ? err.message
      : "Internal Server Error",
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

  return res.status(statusCode).json(response);
};
