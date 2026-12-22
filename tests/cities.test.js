
import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

// Unique city name so repeated test runs don't conflict.
const testCity = {
  name: `TestCity${Date.now()}`,
  state: "TestState",
  country: "India",
};

let cityId;

describe("City API", () => {
  after(async () => {
    // Remove test data after all tests finish.
    await prisma.city.deleteMany({
      where: { name: testCity.name },
    });

    await prisma.$disconnect();
  });

  it("should create a city", async () => {
    const response = await request(app)
      .post("/api/v1/cities")
      .send(testCity);

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, testCity.name);
    assert.equal(response.body.data.state, testCity.state);

    cityId = response.body.data.id;
    assert.ok(cityId);
  });

  it("should get all cities", async () => {
    const response = await request(app)
      .get("/api/v1/cities");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(response.body.results >= 1);

    const city = response.body.data.find(
      (item) => item.id === cityId
    );

    assert.ok(city);
  });

  it("should get a city by ID", async () => {
    const response = await request(app)
      .get(`/api/v1/cities/${cityId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, cityId);
  });

  it("should update a city", async () => {
    const response = await request(app)
      .patch(`/api/v1/cities/${cityId}`)
      .send({ state: "UpdatedTestState" });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.state, "UpdatedTestState");
  });
it("should reject duplicate cities", async () => {
  const response = await request(app)
    .post("/api/v1/cities")
    .send({
      ...testCity,
      state: "UpdatedTestState",
    });

  assert.equal(response.status, 409);
  assert.equal(response.body.success, false);
});

  it("should reject invalid request data", async () => {
    const response = await request(app)
      .post("/api/v1/cities")
      .send({
        name: "A",
        state: "B",
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should reject an invalid UUID", async () => {
    const response = await request(app)
      .get("/api/v1/cities/invalid-id");

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should return 404 for a city that does not exist", async () => {
    const response = await request(app)
      .get("/api/v1/cities/00000000-0000-4000-8000-000000000000");

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });
});
