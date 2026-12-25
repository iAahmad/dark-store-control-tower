
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

describe("Product API", () => {
  let organization;
  let inactiveOrganization;
  let productId;

  const uniqueId = randomUUID();
  const missingId = "00000000-0000-4000-8000-000000000000";

  const productData = {
    sku: `SKU-${uniqueId}`,
    name: `Test Product ${uniqueId}`,
    description: "Test product description",
    brand: "Test Brand",
    unit: "PCS",
    price: 100,
    mrp: 150,
  };

  before(async () => {
    organization = await prisma.organization.create({
      data: {
        name: `Product Test Org ${uniqueId}`,
        slug: `product-test-${uniqueId}`,
      },
    });

    inactiveOrganization = await prisma.organization.create({
      data: {
        name: `Inactive Product Org ${uniqueId}`,
        slug: `inactive-product-${uniqueId}`,
        status: "INACTIVE",
      },
    });
  });

  after(async () => {
    if (organization && inactiveOrganization) {
      await prisma.product.deleteMany({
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
    }

    await prisma.$disconnect();
  });

  it("should create a product", async () => {
    const response = await request(app)
      .post("/api/v1/products")
      .send({
        ...productData,
        organizationId: organization.id,
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.name, productData.name);
    assert.equal(response.body.data.sku, productData.sku);

    productId = response.body.data.id;

    assert.ok(productId);
  });

  it("should get all products", async () => {
    const response = await request(app)
      .get("/api/v1/products");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(response.body.results >= 1);

    assert.ok(
      response.body.data.some((item) => item.id === productId)
    );
  });

  it("should get a product by ID", async () => {
    const response = await request(app)
      .get(`/api/v1/products/${productId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, productId);
  });

  it("should update a product", async () => {
    const response = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .send({
        name: `Updated Product ${uniqueId}`,
        price: 120,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(
      response.body.data.name,
      `Updated Product ${uniqueId}`
    );
  });

  it("should reject duplicate product SKUs", async () => {
    const response = await request(app)
      .post("/api/v1/products")
      .send({
        ...productData,
        name: `Another Product ${uniqueId}`,
        organizationId: organization.id,
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should reject a nonexistent organization", async () => {
    const response = await request(app)
      .post("/api/v1/products")
      .send({
        ...productData,
        sku: `MISSING-${uniqueId}`,
        organizationId: missingId,
      });

    assert.equal(response.status, 404);
  });

  it("should reject product creation for an inactive organization", async () => {
    const response = await request(app)
      .post("/api/v1/products")
      .send({
        ...productData,
        sku: `INACTIVE-${uniqueId}`,
        organizationId: inactiveOrganization.id,
      });

    assert.equal(response.status, 400);
  });

  it("should reject a price greater than MRP", async () => {
    const response = await request(app)
      .post("/api/v1/products")
      .send({
        ...productData,
        sku: `INVALID-PRICE-${uniqueId}`,
        organizationId: organization.id,
        price: 200,
        mrp: 150,
      });

    assert.equal(response.status, 400);
  });

  it("should reject an invalid product UUID", async () => {
    const response = await request(app)
      .get("/api/v1/products/invalid-id");

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent product", async () => {
    const response = await request(app)
      .get(`/api/v1/products/${missingId}`);

    assert.equal(response.status, 404);
  });

  it("should reject an empty update request", async () => {
    const response = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .send({});

    assert.equal(response.status, 400);
  });

  it("should reject an update where price exceeds MRP", async () => {
    const response = await request(app)
      .patch(`/api/v1/products/${productId}`)
      .send({
        price: 200,
      });

    assert.equal(response.status, 400);
  });

  it("should deactivate a product", async () => {
    const response = await request(app)
      .delete(`/api/v1/products/${productId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "INACTIVE");
  });

  it("should reject deactivating an already inactive product", async () => {
    const response = await request(app)
      .delete(`/api/v1/products/${productId}`);

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });
});
