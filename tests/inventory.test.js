
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";

describe("Inventory API", () => {
  let organization;
  let city;
  let organizationCity;
  let store;
  let product;
  let inventoryId;

  const uniqueId = randomUUID();
  const missingId = "00000000-0000-4000-8000-000000000000";

  before(async () => {
    organization = await prisma.organization.create({
      data: {
        name: `Inventory Test Org ${uniqueId}`,
        slug: `inventory-test-${uniqueId}`,
      },
    });

    city = await prisma.city.create({
      data: {
        name: `Inventory Test City ${uniqueId}`,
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
        name: `Inventory Test Store ${uniqueId}`,
        code: `INV-${uniqueId}`,
        address: "Test Market, Patna, Bihar",
        latitude: 25.5941,
        longitude: 85.1376,
        organizationCityId: organizationCity.id,
      },
    });

    product = await prisma.product.create({
      data: {
        organizationId: organization.id,
        sku: `INV-SKU-${uniqueId}`,
        name: `Inventory Test Product ${uniqueId}`,
        unit: "PCS",
        price: 100,
        mrp: 150,
      },
    });
  });

  after(async () => {
    if (inventoryId) {
      await prisma.inventory.deleteMany({
        where: { id: inventoryId },
      });
    }

    if (store) {
      await prisma.inventory.deleteMany({
        where: { storeId: store.id },
      });
    }

    if (product) {
      await prisma.product.deleteMany({
        where: { id: product.id },
      });
    }

    if (store) {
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

  it("should create inventory", async () => {
    const response = await request(app)
      .post("/api/v1/inventory")
      .send({
        storeId: store.id,
        productId: product.id,
        onHand: 20,
        lowStockThreshold: 5,
      });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.onHand, 20);
    assert.equal(response.body.data.reserved, 0);

    inventoryId = response.body.data.id;

    assert.ok(inventoryId);
  });

  it("should reject duplicate inventory for the same store and product", async () => {
    const response = await request(app)
      .post("/api/v1/inventory")
      .send({
        storeId: store.id,
        productId: product.id,
        onHand: 10,
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should get inventory by ID", async () => {
    const response = await request(app)
      .get(`/api/v1/inventory/${inventoryId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, inventoryId);
    assert.equal(response.body.data.available, 20);
  });

  it("should get inventory for a store", async () => {
    const response = await request(app)
      .get(`/api/v1/inventory/store/${store.id}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(
      response.body.data.some((item) => item.id === inventoryId)
    );
  });

  it("should update inventory stock", async () => {
    const response = await request(app)
      .patch(`/api/v1/inventory/${inventoryId}`)
      .send({
        onHand: 30,
        lowStockThreshold: 8,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.onHand, 30);
    assert.equal(response.body.data.lowStockThreshold, 8);
  });

  it("should reserve stock", async () => {
    const response = await request(app)
      .post(`/api/v1/inventory/${inventoryId}/reserve`)
      .send({
        quantity: 5,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.reserved, 5);
    assert.equal(response.body.data.available, 25);
  });

  it("should reject reservation when stock is insufficient", async () => {
    const response = await request(app)
      .post(`/api/v1/inventory/${inventoryId}/reserve`)
      .send({
        quantity: 26,
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should release reserved stock", async () => {
    const response = await request(app)
      .post(`/api/v1/inventory/${inventoryId}/release`)
      .send({
        quantity: 5,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.reserved, 0);
    assert.equal(response.body.data.available, 30);
  });

  it("should reject releasing more stock than reserved", async () => {
    const response = await request(app)
      .post(`/api/v1/inventory/${inventoryId}/release`)
      .send({
        quantity: 1,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should detect low stock", async () => {
    await request(app)
      .patch(`/api/v1/inventory/${inventoryId}`)
      .send({
        onHand: 4,
      });

    const response = await request(app)
      .get(`/api/v1/inventory/store/${store.id}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data[0].available, 4);
    assert.equal(response.body.data[0].isLowStock, true);
  });

  it("should reject negative stock quantity", async () => {
    const response = await request(app)
      .patch(`/api/v1/inventory/${inventoryId}`)
      .send({
        onHand: -1,
      });

    assert.equal(response.status, 400);
  });

  it("should reject an invalid inventory UUID", async () => {
    const response = await request(app)
      .get("/api/v1/inventory/invalid-id");

    assert.equal(response.status, 400);
  });

  it("should return 404 for nonexistent inventory", async () => {
    const response = await request(app)
      .get(`/api/v1/inventory/${missingId}`);

    assert.equal(response.status, 404);
  });

  it("should reject invalid reservation quantity", async () => {
    const response = await request(app)
      .post(`/api/v1/inventory/${inventoryId}/reserve`)
      .send({
        quantity: 0,
      });

    assert.equal(response.status, 400);
  });

  it("should reject inventory creation with invalid store ID", async () => {
    const response = await request(app)
      .post("/api/v1/inventory")
      .send({
        storeId: "invalid-id",
        productId: product.id,
        onHand: 10,
      });

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent store inventory", async () => {
    const response = await request(app)
      .get(`/api/v1/inventory/store/${missingId}`);

    assert.equal(response.status, 404);
  });
});
