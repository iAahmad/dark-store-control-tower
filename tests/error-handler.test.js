
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { errorHandler } from "../src/middlewares/errorHandler.js";
import AppError from "../src/utils/AppError.js";

const createMockResponse = (headersSent = false) => {
  const res = {
    headersSent,
    statusCode: null,
    body: null,

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(payload) {
      this.body = payload;
      return this;
    },
  };

  return res;
};

describe("Error Handler", () => {
  it("should return an operational error with its correct status and message", () => {
    const req = {
      id: "test-request-1",
      method: "GET",
      originalUrl: "/api/v1/stores",
    };

    const res = createMockResponse();
    const next = () => {};

    const error = new AppError("Store not found", 404);

    errorHandler(error, req, res, next);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Store not found");
    assert.equal(res.body.requestId, "test-request-1");
  });

  it("should hide unexpected server error messages", () => {
    const req = {
      id: "test-request-2",
      method: "GET",
      originalUrl: "/api/v1/stores",
    };

    const res = createMockResponse();
    const next = () => {};

    const error = new Error("Database password leaked");

    errorHandler(error, req, res, next);

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Internal Server Error");
  });

  it("should not expose an unexpected error message even if it has a 400 statusCode", () => {
    const req = {
      id: "test-request-3",
      method: "POST",
      originalUrl: "/api/v1/orders",
    };

    const res = createMockResponse();
    const next = () => {};

    const error = new Error("Sensitive internal information");
    error.statusCode = 400;

    errorHandler(error, req, res, next);

    assert.equal(res.statusCode, 500);
    assert.equal(res.body.message, "Internal Server Error");
  });

  it("should pass the error to next when response headers are already sent", () => {
    const req = {
      id: "test-request-4",
      method: "GET",
      originalUrl: "/api/v1/stores",
    };

    const res = createMockResponse(true);
    let receivedError = null;

    const error = new Error("Response already started");

    const next = (nextError) => {
      receivedError = nextError;
    };

    errorHandler(error, req, res, next);

    assert.equal(receivedError, error);
    assert.equal(res.statusCode, null);
    assert.equal(res.body, null);
  });
});
