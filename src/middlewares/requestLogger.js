
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";
import { logger } from "../config/logger.js";

export const requestLogger = pinoHttp({
  logger,

  genReqId: (req, res) => {
    const requestId = randomUUID();

    res.setHeader("X-Request-ID", requestId);

    return requestId;
  },
});
