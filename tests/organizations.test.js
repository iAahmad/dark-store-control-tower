import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

// Unique organization data for every test run.
const testOrganization = {
  name: `Test Organization ${Date.now()}`,
  slug: `test-organization-${Date.now()}`,
};

let organizationId;

describe("Organization API", () => {
  after(async () => {
    // Clean up test data after all tests finish.
    await prisma.organization.deleteMany({
      where: {
        slug: testOrganization.slug,
      },
    });

    await prisma.$disconnect();
  });

  it("should create an organization", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .send(testOrganization);

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, testOrganization.name);
    assert.equal(response.body.data.slug, testOrganization.slug);

    organizationId = response.body.data.id;

    assert.ok(organizationId);
  });

  it("should get all organizations", async () => {
    const response = await request(app)
      .get("/api/v1/organizations");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(response.body.results >= 1);

    const organization = response.body.data.find(
      (item) => item.id === organizationId
    );

    assert.ok(organization);
  });

  it("should get an organization by ID", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, organizationId);
  });

  it("should update an organization", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}`)
      .send({
        name: "Updated Test Organization",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, "Updated Test Organization");
  });

  it("should reject duplicate organization slugs", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .send(testOrganization);

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should reject invalid organization data", async () => {
    const response = await request(app)
      .post("/api/v1/organizations")
      .send({
        name: "A",
        slug: "INVALID SLUG",
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should reject an invalid UUID", async () => {
    const response = await request(app)
      .get("/api/v1/organizations/invalid-id");

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should return 404 for a nonexistent organization", async () => {
    const response = await request(app)
      .get("/api/v1/organizations/00000000-0000-4000-8000-000000000000");

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });

  it("should reject an empty update request", async () => {
    const response = await request(app)
      .patch(`/api/v1/organizations/${organizationId}`)
      .send({});

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should deactivate an organization", async () => {
    const response = await request(app)
      .delete(`/api/v1/organizations/${organizationId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "INACTIVE");
  });

  it("should return the organization with inactive status", async () => {
    const response = await request(app)
      .get(`/api/v1/organizations/${organizationId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, "INACTIVE");
  });
});
