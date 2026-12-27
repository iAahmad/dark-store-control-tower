
import {
  before,
  after,
  describe,
  it,
} from "node:test";

import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";

import app from "../src/app.js";
import { prisma } from "../src/config/prisma.js";
import {
  connectRedis,
  disconnectRedis,
  redisClient,
} from "../src/config/redis.js";

import {
  getCache,
  deleteCache,
} from "../src/utils/cache.js";

describe("Product API Redis caching", () => {
  const uniqueId = randomUUID();

  const listCacheKey = "products:list:v1";
  const detailCacheKey = (id) => `products:detail:v1:${id}`;

  let organization;
  let product;
  let secondProduct;

  before(async () => {
    await prisma.$connect();
    await connectRedis();

    await deleteCache(listCacheKey);

    organization = await prisma.organization.create({
      data: {
        name: `Product Cache Org ${uniqueId}`,
        slug: `product-cache-${uniqueId}`,
      },
    });

    product = await prisma.product.create({
      data: {
        organizationId: organization.id,
        sku: `CACHE-${uniqueId}`,
        name: `Cache Test Product ${uniqueId}`,
        description: "Product cache test",
        brand: "Test Brand",
        price: 100,
        mrp: 120,
      },
    });
  });

  after(async () => {
    if (!redisClient.isReady) {
      await connectRedis();
    }

    await deleteCache(
      listCacheKey,
      ...(product ? [detailCacheKey(product.id)] : []),
      ...(secondProduct ? [detailCacheKey(secondProduct.id)] : [])
    );

    await prisma.product.deleteMany({
      where: {
        organizationId: organization.id,
      },
    });

    await prisma.organization.delete({
      where: { id: organization.id },
    });

    await disconnectRedis();
    await prisma.$disconnect();
  });

  // TEST 1: Product list cache hit
  it("should return cached product list on the second request", async () => {
    await deleteCache(listCacheKey);

    const firstResponse = await request(app)
      .get("/api/v1/products");

    assert.equal(firstResponse.status, 200);

    const cachedProducts = await getCache(listCacheKey);

    assert.ok(Array.isArray(cachedProducts));
    assert.ok(cachedProducts.some((item) => item.id === product.id));

    // Create another product directly in DB.
    secondProduct = await prisma.product.create({
      data: {
        organizationId: organization.id,
        sku: `CACHE-SECOND-${uniqueId}`,
        name: `Second Cache Product ${uniqueId}`,
        price: 150,
        mrp: 180,
      },
    });

    const secondResponse = await request(app)
      .get("/api/v1/products");

    assert.equal(secondResponse.status, 200);

    // Cached list should not contain the newly created product.
    assert.equal(
      secondResponse.body.data.some(
        (item) => item.id === secondProduct.id
      ),
      false
    );

    // Delete cache and fetch fresh data.
    await deleteCache(listCacheKey);

    const freshResponse = await request(app)
      .get("/api/v1/products");

    assert.equal(freshResponse.status, 200);

    assert.ok(
      freshResponse.body.data.some(
        (item) => item.id === secondProduct.id
      )
    );
  });

  // TEST 2: Product detail cache hit
  it("should return cached product details on the second request", async () => {
    const cacheKey = detailCacheKey(product.id);

    await deleteCache(cacheKey);

    const firstResponse = await request(app)
      .get(`/api/v1/products/${product.id}`);

    assert.equal(firstResponse.status, 200);
    assert.ok(await getCache(cacheKey));

    // Update directly in DB without cache invalidation.
    await prisma.product.update({
      where: { id: product.id },
      data: {
        name: `Direct DB Update ${uniqueId}`,
      },
    });

    const secondResponse = await request(app)
      .get(`/api/v1/products/${product.id}`);

    assert.equal(secondResponse.status, 200);

    // API should still return the cached old name.
    assert.equal(
      secondResponse.body.data.name,
      `Cache Test Product ${uniqueId}`
    );

    // Restore DB value for following tests.
    await prisma.product.update({
      where: { id: product.id },
      data: {
        name: `Cache Test Product ${uniqueId}`,
      },
    });

    await deleteCache(cacheKey);
  });

  // TEST 3: Product cache invalidation after update
  it("should invalidate product list and detail cache after updating a product", async () => {
    const cacheKey = detailCacheKey(product.id);

    await request(app).get("/api/v1/products");
    await request(app).get(`/api/v1/products/${product.id}`);

    assert.ok(await getCache(listCacheKey));
    assert.ok(await getCache(cacheKey));

    const updatedName = `Updated Product ${uniqueId}`;

    const updateResponse = await request(app)
      .patch(`/api/v1/products/${product.id}`)
      .send({
        name: updatedName,
      });

    assert.equal(updateResponse.status, 200);
    assert.equal(updateResponse.body.data.name, updatedName);

    assert.equal(await getCache(listCacheKey), null);
    assert.equal(await getCache(cacheKey), null);

    const freshResponse = await request(app)
      .get(`/api/v1/products/${product.id}`);

    assert.equal(freshResponse.status, 200);
    assert.equal(freshResponse.body.data.name, updatedName);
  });

  // TEST 4: Product list cache invalidation after create
  it("should invalidate product list cache after creating a product", async () => {
    await deleteCache(listCacheKey);

    const firstResponse = await request(app)
      .get("/api/v1/products");

    assert.equal(firstResponse.status, 200);
    assert.ok(await getCache(listCacheKey));

    const createResponse = await request(app)
      .post("/api/v1/products")
      .send({
        organizationId: organization.id,
        sku: `API-CREATE-${uniqueId}`,
        name: `API Created Product ${uniqueId}`,
        price: 200,
        mrp: 250,
      });

    assert.equal(createResponse.status, 201);
    assert.equal(createResponse.body.success, true);

    const createdProduct = createResponse.body.data;

    assert.ok(createdProduct.id);

    // Old list cache should be deleted.
    assert.equal(await getCache(listCacheKey), null);

    const freshResponse = await request(app)
      .get("/api/v1/products");

    assert.equal(freshResponse.status, 200);

    assert.ok(
      freshResponse.body.data.some(
        (item) => item.id === createdProduct.id
      )
    );
  });

  // TEST 5: Product list and detail cache invalidation after deactivate
  it("should invalidate product list and detail cache after deactivating a product", async () => {
    const cacheKey = detailCacheKey(secondProduct.id);

    const listResponse = await request(app)
      .get("/api/v1/products");

    assert.equal(listResponse.status, 200);
    assert.ok(await getCache(listCacheKey));

    const detailResponse = await request(app)
      .get(`/api/v1/products/${secondProduct.id}`);

    assert.equal(detailResponse.status, 200);
    assert.ok(await getCache(cacheKey));

    const deactivateResponse = await request(app)
      .delete(`/api/v1/products/${secondProduct.id}`);

    assert.equal(deactivateResponse.status, 200);
    assert.equal(deactivateResponse.body.success, true);
    assert.equal(deactivateResponse.body.data.status, "INACTIVE");

    assert.equal(await getCache(listCacheKey), null);
    assert.equal(await getCache(cacheKey), null);

    const freshResponse = await request(app)
      .get(`/api/v1/products/${secondProduct.id}`);

    assert.equal(freshResponse.status, 200);
    assert.equal(freshResponse.body.data.status, "INACTIVE");
  });

  // TEST 6: Redis unavailable fallback
  it("should fetch products from the database when Redis is unavailable", async () => {
    await disconnectRedis();

    try {
      const response = await request(app)
        .get(`/api/v1/products/${product.id}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.id, product.id);
    } finally {
      await connectRedis();
    }
  });
});
