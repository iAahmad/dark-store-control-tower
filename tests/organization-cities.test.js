
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

describe("Organization-City Association API", () => {
  let organization;
  let inactiveOrganization;
  let city;
  let secondCity;

  const missingId = "00000000-0000-4000-8000-000000000000";

  before(async () => {
    const uniqueId = randomUUID();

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

    secondCity = await prisma.city.create({
      data: {
        name: `Second City ${uniqueId}`,
        state: "Bihar",
        country: "India",
      },
    });
  });

  after(async () => {
    await prisma.organizationCity.deleteMany({
      where: {
        organizationId: {
          in: [organization.id, inactiveOrganization.id],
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
      where: {
        id: {
          in: [city.id, secondCity.id],
        },
      },
    });
  });

  it("should assign a city to an organization", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organization.id}/cities`)
      .send({ cityId: city.id });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.organizationId, organization.id);
    assert.equal(response.body.data.cityId, city.id);
  });

  it("should get all cities assigned to an organization", async () => {
    const response = await request(app).get(
      `/api/v1/organizations/${organization.id}/cities`
    );

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.results, 1);
    assert.equal(response.body.data[0].city.id, city.id);
  });

  it("should reject duplicate city assignment", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organization.id}/cities`)
      .send({ cityId: city.id });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should reject an invalid organization UUID", async () => {
    const response = await request(app)
      .get("/api/v1/organizations/invalid-id/cities");

    assert.equal(response.status, 400);
  });

  it("should return 404 if organization does not exist", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${missingId}/cities`);

    assert.equal(response.status, 404);
  });

  it("should return 404 if city does not exist", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${organization.id}/cities`)
      .send({ cityId: missingId });

    assert.equal(response.status, 404);
  });

  it("should reject city assignment to an inactive organization", async () => {
    const response = await request(app)
      .post(`/api/v1/organizations/${inactiveOrganization.id}/cities`)
      .send({ cityId: secondCity.id });

    assert.equal(response.status, 400);
  });

  it("should remove a city assignment from an organization", async () => {
    const response = await request(app).delete(
      `/api/v1/organizations/${organization.id}/cities/${city.id}`
    );

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.organizationId, organization.id);
    assert.equal(response.body.data.cityId, city.id);
  });

  it("should return 404 when deleting a nonexistent assignment", async () => {
    const response = await request(app).delete(
      `/api/v1/organizations/${organization.id}/cities/${city.id}`
    );

    assert.equal(response.status, 404);
  });
});
