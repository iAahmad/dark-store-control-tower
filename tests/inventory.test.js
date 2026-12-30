
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import { generateAccessToken } from "../src/modules/auth/auth.token.js";

import {
  connectRedis,
  disconnectRedis,
} from "../src/config/redis.js";

import {
  getCache,
  setCache,
  deleteCache,
} from "../src/utils/cache.js";

import {
  inventoryDetailCacheKey,
  storeInventoryCacheKey,
} from "../src/modules/inventory/inventory.cache.js";

describe("Inventory API", () => {
  let organization;
  let user;
  let accessToken;
  let city;
  let organizationCity;
  let store;
  let product;
  let inventoryId;

  const uniqueId = randomUUID();
  const missingId = "00000000-0000-4000-8000-000000000000";

  const authenticatedRequest = {
    get: (path) =>
      request(app)
        .get(path)
        .set("Authorization", `Bearer ${accessToken}`),

    post: (path) =>
      request(app)
        .post(path)
        .set("Authorization", `Bearer ${accessToken}`),

    patch: (path) =>
      request(app)
        .patch(path)
        .set("Authorization", `Bearer ${accessToken}`),
  };

  before(async () => {
    await prisma.$connect();
    await connectRedis();

    organization = await prisma.organization.create({
      data: {
        name: `Inventory Test Org ${uniqueId}`,
        slug: `inventory-test-${uniqueId}`,
      },
    });

    user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        name: "Inventory Test User",
        email: `inventory-user-${uniqueId}@example.com`,
        passwordHash: "test-password-hash",
        role: "OWNER",
        status: "ACTIVE",
      },
    });

    accessToken = await generateAccessToken(user);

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
    if (inventoryId && store) {
      await deleteCache(
        inventoryDetailCacheKey(inventoryId),
        storeInventoryCacheKey(store.id)
      );
    }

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

    if (user) {
      await prisma.user.deleteMany({
        where: { id: user.id },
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

    await disconnectRedis();
    await prisma.$disconnect();
  });

  // ============================================
  // INVENTORY CRUD TESTS
  // ============================================

  it("should create inventory", async () => {
    const response = await authenticatedRequest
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
    const response = await authenticatedRequest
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
    const response = await authenticatedRequest
      .get(`/api/v1/inventory/${inventoryId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, inventoryId);
    assert.equal(response.body.data.available, 20);
  });

  it("should get inventory for a store", async () => {
    const response = await authenticatedRequest
      .get(`/api/v1/inventory/store/${store.id}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);

    assert.ok(
      response.body.data.some((item) => item.id === inventoryId)
    );
  });

  it("should update inventory stock", async () => {
    const response = await authenticatedRequest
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

  // ============================================
  // STOCK RESERVATION TESTS
  // ============================================

  it("should reserve stock", async () => {
    const response = await authenticatedRequest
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
    const response = await authenticatedRequest
      .post(`/api/v1/inventory/${inventoryId}/reserve`)
      .send({
        quantity: 26,
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should release reserved stock", async () => {
    const response = await authenticatedRequest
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
    const response = await authenticatedRequest
      .post(`/api/v1/inventory/${inventoryId}/release`)
      .send({
        quantity: 1,
      });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  // ============================================
  // INVENTORY CACHE INVALIDATION TESTS
  // ============================================

  it("should invalidate inventory caches after stock update", async () => {
    const detailKey = inventoryDetailCacheKey(inventoryId);
    const storeKey = storeInventoryCacheKey(store.id);

    assert.equal(
      await setCache(detailKey, {
        id: inventoryId,
        onHand: 30,
        reserved: 0,
      }),
      true
    );

    assert.equal(
      await setCache(storeKey, [
        {
          id: inventoryId,
          onHand: 30,
          reserved: 0,
        },
      ]),
      true
    );

    const response = await authenticatedRequest
      .patch(`/api/v1/inventory/${inventoryId}`)
      .send({
        onHand: 29,
      });

    assert.equal(response.status, 200);
    assert.equal(await getCache(detailKey), null);
    assert.equal(await getCache(storeKey), null);
  });

  it("should invalidate and refresh inventory caches after stock reservation", async () => {
    const detailKey = inventoryDetailCacheKey(inventoryId);
    const storeKey = storeInventoryCacheKey(store.id);

    assert.equal(
      await setCache(detailKey, {
        id: inventoryId,
        onHand: 29,
        reserved: 0,
      }),
      true
    );

    assert.equal(
      await setCache(storeKey, [
        {
          id: inventoryId,
          onHand: 29,
          reserved: 0,
        },
      ]),
      true
    );

    const response = await authenticatedRequest
      .post(`/api/v1/inventory/${inventoryId}/reserve`)
      .send({
        quantity: 2,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.reserved, 2);
    assert.equal(response.body.data.available, 27);

    const cachedInventory = await getCache(detailKey);

    assert.notEqual(cachedInventory, null);
    assert.equal(cachedInventory.reserved, 2);
    assert.equal(cachedInventory.available, 27);

    assert.equal(await getCache(storeKey), null);
  });

  it("should invalidate and refresh inventory caches after stock release", async () => {
    const detailKey = inventoryDetailCacheKey(inventoryId);
    const storeKey = storeInventoryCacheKey(store.id);

    assert.equal(
      await setCache(detailKey, {
        id: inventoryId,
        onHand: 29,
        reserved: 2,
      }),
      true
    );

    assert.equal(
      await setCache(storeKey, [
        {
          id: inventoryId,
          onHand: 29,
          reserved: 2,
        },
      ]),
      true
    );

    const response = await authenticatedRequest
      .post(`/api/v1/inventory/${inventoryId}/release`)
      .send({
        quantity: 2,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.reserved, 0);
    assert.equal(response.body.data.available, 29);

    const cachedInventory = await getCache(detailKey);

    assert.notEqual(cachedInventory, null);
    assert.equal(cachedInventory.reserved, 0);
    assert.equal(cachedInventory.available, 29);

    assert.equal(await getCache(storeKey), null);
  });

  // ============================================
  // CONCURRENT RESERVATION TEST
  // ============================================

  it("should prevent overselling during concurrent stock reservations", async () => {
    const requests = await Promise.all([
      authenticatedRequest
        .post(`/api/v1/inventory/${inventoryId}/reserve`)
        .send({
          quantity: 20,
        }),

      authenticatedRequest
        .post(`/api/v1/inventory/${inventoryId}/reserve`)
        .send({
          quantity: 20,
        }),
    ]);

    const statuses = requests
      .map((response) => response.status)
      .sort((a, b) => a - b);

    assert.deepEqual(statuses, [200, 409]);

    const updatedInventory = await prisma.inventory.findUnique({
      where: { id: inventoryId },
    });

    assert.equal(updatedInventory.reserved, 20);

    assert.ok(
      updatedInventory.reserved <= updatedInventory.onHand
    );

    const releaseResponse = await authenticatedRequest
      .post(`/api/v1/inventory/${inventoryId}/release`)
      .send({
        quantity: 20,
      });

    assert.equal(releaseResponse.status, 200);
    assert.equal(releaseResponse.body.data.reserved, 0);
  });

  // ============================================
  // LOW STOCK TEST
  // ============================================

  it("should detect low stock", async () => {
    const updateResponse = await authenticatedRequest
      .patch(`/api/v1/inventory/${inventoryId}`)
      .send({
        onHand: 4,
      });

    assert.equal(updateResponse.status, 200);

    const response = await authenticatedRequest
      .get(`/api/v1/inventory/store/${store.id}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data[0].available, 4);
    assert.equal(response.body.data[0].isLowStock, true);
  });

  // ============================================
  // VALIDATION TESTS
  // ============================================

  it("should reject negative stock quantity", async () => {
    const response = await authenticatedRequest
      .patch(`/api/v1/inventory/${inventoryId}`)
      .send({
        onHand: -1,
      });

    assert.equal(response.status, 400);
  });

  it("should reject an invalid inventory UUID", async () => {
    const response = await authenticatedRequest
      .get("/api/v1/inventory/invalid-id");

    assert.equal(response.status, 400);
  });

  it("should return 404 for nonexistent inventory", async () => {
    const response = await authenticatedRequest
      .get(`/api/v1/inventory/${missingId}`);

    assert.equal(response.status, 404);
  });

  it("should reject invalid reservation quantity", async () => {
    const response = await authenticatedRequest
      .post(`/api/v1/inventory/${inventoryId}/reserve`)
      .send({
        quantity: 0,
      });

    assert.equal(response.status, 400);
  });

  it("should reject inventory creation with invalid store ID", async () => {
    const response = await authenticatedRequest
      .post("/api/v1/inventory")
      .send({
        storeId: "invalid-id",
        productId: product.id,
        onHand: 10,
      });

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent store inventory", async () => {
    const response = await authenticatedRequest
      .get(`/api/v1/inventory/store/${missingId}`);

    assert.equal(response.status, 404);
  });
});
