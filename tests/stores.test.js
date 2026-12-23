
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

describe("Store API", () => {
  let organization;
  let inactiveOrganization;
  let city;
  let organizationCity;
  let inactiveOrganizationCity;
  let storeId;

  const uniqueId = randomUUID();
  const missingId = "00000000-0000-4000-8000-000000000000";

  const storeData = {
    name: `Test Store ${uniqueId}`,
    code: `STORE-${uniqueId}`,
    address: "Test Market, Patna, Bihar",
    latitude: 25.5941,
    longitude: 85.1376,
  };

  before(async () => {
    organization = await prisma.organization.create({
      data: {
        name: `Test Organization ${uniqueId}`,
        slug: `test-org-${uniqueId}`,
      },
    });

    inactiveOrganization = await prisma.organization.create({
      data: {
        name: `Inactive Organization ${uniqueId}`,
        slug: `inactive-org-${uniqueId}`,
        status: "INACTIVE",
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

    inactiveOrganizationCity = await prisma.organizationCity.create({
      data: {
        organizationId: inactiveOrganization.id,
        cityId: city.id,
      },
    });
  });

  after(async () => {
    await prisma.store.deleteMany({
      where: {
        organizationCityId: {
          in: [
            organizationCity.id,
            inactiveOrganizationCity.id,
          ],
        },
      },
    });

    await prisma.organizationCity.deleteMany({
      where: {
        id: {
          in: [
            organizationCity.id,
            inactiveOrganizationCity.id,
          ],
        },
      },
    });

    await prisma.organization.deleteMany({
      where: {
        id: {
          in: [organization.id, inactiveOrganization.id],
        },
      },
    });

    await prisma.city.deleteMany({
      where: { id: city.id },
    });

    await prisma.$disconnect();
  });

  it("should create a store", async () => {
    const response = await request(app)
      .post("/api/v1/stores")
      .send({
        ...storeData,
        organizationCityId: organizationCity.id,
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, storeData.name);
    assert.equal(response.body.data.code, storeData.code);

    storeId = response.body.data.id;

    assert.ok(storeId);
  });

  it("should get all stores", async () => {
    const response = await request(app)
      .get("/api/v1/stores");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(response.body.results >= 1);

    const store = response.body.data.find(
      (item) => item.id === storeId
    );

    assert.ok(store);
  });

  it("should get a store by ID", async () => {
    const response = await request(app)
      .get(`/api/v1/stores/${storeId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, storeId);
  });

  it("should update a store", async () => {
    const response = await request(app)
      .patch(`/api/v1/stores/${storeId}`)
      .send({
        name: `Updated Store ${uniqueId}`,
        address: "Updated Market, Patna, Bihar",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(
      response.body.data.name,
      `Updated Store ${uniqueId}`
    );
  });

  it("should reject duplicate store codes", async () => {
    const response = await request(app)
      .post("/api/v1/stores")
      .send({
        ...storeData,
        name: `Another Store ${uniqueId}`,
        organizationCityId: organizationCity.id,
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should reject invalid store data", async () => {
    const response = await request(app)
      .post("/api/v1/stores")
      .send({
        ...storeData,
        organizationCityId: organizationCity.id,
        latitude: 100,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should reject an invalid organization-city UUID", async () => {
    const response = await request(app)
      .post("/api/v1/stores")
      .send({
        ...storeData,
        code: `INVALID-${uniqueId}`,
        organizationCityId: "invalid-id",
      });

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent organization-city association", async () => {
    const response = await request(app)
      .post("/api/v1/stores")
      .send({
        ...storeData,
        code: `MISSING-${uniqueId}`,
        organizationCityId: missingId,
      });

    assert.equal(response.status, 404);
  });

  it("should reject store creation for an inactive organization", async () => {
    const response = await request(app)
      .post("/api/v1/stores")
      .send({
        ...storeData,
        code: `INACTIVE-${uniqueId}`,
        organizationCityId: inactiveOrganizationCity.id,
      });

    assert.equal(response.status, 400);
  });

  it("should reject an invalid store UUID", async () => {
    const response = await request(app)
      .get("/api/v1/stores/invalid-id");

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent store", async () => {
    const response = await request(app)
      .get(`/api/v1/stores/${missingId}`);

    assert.equal(response.status, 404);
  });

  it("should reject an empty update request", async () => {
    const response = await request(app)
      .patch(`/api/v1/stores/${storeId}`)
      .send({});

    assert.equal(response.status, 400);
  });

  it("should deactivate a store", async () => {
    const response = await request(app)
      .delete(`/api/v1/stores/${storeId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "INACTIVE");
  });

  it("should reject deactivating an already inactive store", async () => {
    const response = await request(app)
      .delete(`/api/v1/stores/${storeId}`);

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });
});
