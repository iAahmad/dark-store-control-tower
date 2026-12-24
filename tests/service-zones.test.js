
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

describe("Service Zone API", () => {
  let organization;
  let city;
  let organizationCity;
  let store;
  let serviceZoneId;

  const uniqueId = randomUUID();
  const missingId = "00000000-0000-4000-8000-000000000000";

  const validBoundary = {
    type: "Polygon",
    coordinates: [
      [
        [85.10, 25.60],
        [85.15, 25.60],
        [85.15, 25.65],
        [85.10, 25.65],
        [85.10, 25.60],
      ],
    ],
  };

  const serviceZoneData = {
    name: `Test Service Zone ${uniqueId}`,
    boundary: validBoundary,
  };

  before(async () => {
    organization = await prisma.organization.create({
      data: {
        name: `Test Organization ${uniqueId}`,
        slug: `test-org-${uniqueId}`,
      },
    });

    city = await prisma.city.create({
      data: {
        name: `Test City ${uniqueId}`,
        state: "Bihar",
        country: "India",
      },
    });

    organizationCity = await prisma.organizationCity.create({
      data: {
        organizationId: organization.id,
        cityId: city.id,
      },
    });

    store = await prisma.store.create({
      data: {
        organizationCityId: organizationCity.id,
        name: `Test Store ${uniqueId}`,
        code: `STORE-${uniqueId}`,
        address: "Test Market, Patna, Bihar",
        latitude: 25.5941,
        longitude: 85.1376,
      },
    });
  });

  after(async () => {
    if (store) {
      await prisma.serviceZone.deleteMany({
        where: { storeId: store.id },
      });

      await prisma.store.deleteMany({
        where: { id: store.id },
      });
    }

    if (organizationCity) {
      await prisma.organizationCity.deleteMany({
        where: { id: organizationCity.id },
      });
    }

    if (organization) {
      await prisma.organization.deleteMany({
        where: { id: organization.id },
      });
    }

    if (city) {
      await prisma.city.deleteMany({
        where: { id: city.id },
      });
    }

    await prisma.$disconnect();
  });

  it("should create a service zone", async () => {
    const response = await request(app)
      .post("/api/v1/service-zones")
      .send({
        ...serviceZoneData,
        storeId: store.id,
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, serviceZoneData.name);
    assert.equal(response.body.data.storeId, store.id);
    assert.equal(response.body.data.boundary.type, "Polygon");

    serviceZoneId = response.body.data.id;

    assert.ok(serviceZoneId);
  });

  it("should get all service zones", async () => {
    const response = await request(app)
      .get("/api/v1/service-zones");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    const zone = response.body.data.find(
      (item) => item.id === serviceZoneId
    );

    assert.ok(zone);
  });

  it("should get a service zone by ID", async () => {
    const response = await request(app)
      .get(`/api/v1/service-zones/${serviceZoneId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, serviceZoneId);
  });

  it("should reject a self-intersecting polygon", async () => {
    const invalidBoundary = {
      type: "Polygon",
      coordinates: [
        [
          [85.10, 25.60],
          [85.15, 25.65],
          [85.10, 25.65],
          [85.15, 25.60],
          [85.10, 25.60],
        ],
      ],
    };

    const response = await request(app)
      .post("/api/v1/service-zones")
      .send({
        ...serviceZoneData,
        name: `Invalid Zone ${uniqueId}`,
        boundary: invalidBoundary,
        storeId: store.id,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /Invalid service zone polygon/);
  });

  it("should reject a nonexistent store", async () => {
    const response = await request(app)
      .post("/api/v1/service-zones")
      .send({
        ...serviceZoneData,
        name: `Missing Store Zone ${uniqueId}`,
        storeId: missingId,
      });

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });

  it("should reject an invalid store UUID", async () => {
    const response = await request(app)
      .post("/api/v1/service-zones")
      .send({
        ...serviceZoneData,
        storeId: "invalid-store-id",
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should reject an invalid service zone UUID", async () => {
    const response = await request(app)
      .get("/api/v1/service-zones/invalid-id");

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent service zone", async () => {
    const response = await request(app)
      .get(`/api/v1/service-zones/${missingId}`);

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });
});
