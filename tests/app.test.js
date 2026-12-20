
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";

describe("Application", () => {
  it("should return a healthy response", async () => {
    const response = await request(app)
      .get("/api/v1/health");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.message, "Server is healthy");
    assert.ok(response.body.timestamp);
    assert.ok(response.headers["x-request-id"]);
  });

  it("should return 404 for an unknown route", async () => {
    const response = await request(app)
      .get("/api/v1/unknown");

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.statusCode, 404);
    assert.equal(
      response.body.message,
      "Route not found: GET /api/v1/unknown"
    );
    assert.ok(response.body.requestId);
  });
});
