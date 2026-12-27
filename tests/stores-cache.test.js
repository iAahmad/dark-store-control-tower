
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
  setCache,
  deleteCache,
} from "../src/utils/cache.js";

describe("Store API Redis caching", () => {
  const uniqueId = randomUUID();

  const listCacheKey = "stores:list:v1";
  const detailCacheKey = (id) => `stores:detail:v1:${id}`;

  let organization;
  let city;
  let organizationCity;
  let store;
  let secondStore;

  before(async () => {
    await prisma.$connect();
    await connectRedis();

    await deleteCache(listCacheKey);

    organization = await prisma.organization.create({
      data: {
        name: `Cache Test Org ${uniqueId}`,
        slug: `cache-test-${uniqueId}`,
      },
    });

    city = await prisma.city.create({
      data: {
        name: `Cache Test City ${uniqueId}`,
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
        name: `Cache Store ${uniqueId}`,
        code: `CACHE-${uniqueId}`,
        address: "Test Market, Patna, Bihar",
        latitude: 25.5941,
        longitude: 85.1376,
        organizationCityId: organizationCity.id,
      },
    });
  });

  after(async () => {
    if (!redisIsReady()) {
      await connectRedis();
    }

    await deleteCache(
      listCacheKey,
      detailCacheKey(store.id),
      ...(secondStore ? [detailCacheKey(secondStore.id)] : [])
    );

    await prisma.store.deleteMany({
      where: {
        organizationCityId: organizationCity.id,
      },
    });

    await prisma.organizationCity.delete({
      where: { id: organizationCity.id },
    });

    await prisma.organization.delete({
      where: { id: organization.id },
    });

    await prisma.city.delete({
      where: { id: city.id },
    });

    await disconnectRedis();
    await prisma.$disconnect();
  });

  // TEST 1: Store list cache hit
  it("should return cached store list on the second request", async () => {
    await deleteCache(listCacheKey);

    const firstResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(firstResponse.status, 200);

    const cachedStores = await getCache(listCacheKey);

    assert.ok(Array.isArray(cachedStores));
    assert.ok(cachedStores.some((item) => item.id === store.id));

    // Create another store directly in DB.
    secondStore = await prisma.store.create({
      data: {
        name: `Second Cache Store ${uniqueId}`,
        code: `CACHE-SECOND-${uniqueId}`,
        address: "Another Market, Patna, Bihar",
        latitude: 25.6000,
        longitude: 85.1400,
        organizationCityId: organizationCity.id,
      },
    });

    const secondResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(secondResponse.status, 200);

    // Cached list should not contain the newly created store.
    assert.equal(
      secondResponse.body.data.some(
        (item) => item.id === secondStore.id
      ),
      false
    );

    // Delete cache and fetch fresh data.
    await deleteCache(listCacheKey);

    const freshResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(freshResponse.status, 200);

    assert.ok(
      freshResponse.body.data.some(
        (item) => item.id === secondStore.id
      )
    );
  });

  // TEST 2: Store detail cache invalidation after update
  it("should invalidate store detail cache after updating a store", async () => {
    const cacheKey = detailCacheKey(store.id);

    const firstResponse = await request(app)
      .get(`/api/v1/stores/${store.id}`);

    assert.equal(firstResponse.status, 200);
    assert.ok(await getCache(cacheKey));

    const updatedName = `Updated Cache Store ${uniqueId}`;

    const updateResponse = await request(app)
      .patch(`/api/v1/stores/${store.id}`)
      .send({
        name: updatedName,
      });

    assert.equal(updateResponse.status, 200);
    assert.equal(updateResponse.body.data.name, updatedName);

    assert.equal(await getCache(cacheKey), null);

    const freshResponse = await request(app)
      .get(`/api/v1/stores/${store.id}`);

    assert.equal(freshResponse.status, 200);
    assert.equal(freshResponse.body.data.name, updatedName);
  });

  // TEST 3: Store list cache invalidation after create
  it("should invalidate store list cache after creating a store", async () => {
    await deleteCache(listCacheKey);

    const firstResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(firstResponse.status, 200);
    assert.ok(await getCache(listCacheKey));

    const createResponse = await request(app)
      .post("/api/v1/stores")
      .send({
        organizationCityId: organizationCity.id,
        name: `API Created Store ${uniqueId}`,
        code: `API-CREATE-${uniqueId}`,
        address: "New Market, Patna, Bihar",
        latitude: 25.6100,
        longitude: 85.1500,
      });

    assert.equal(createResponse.status, 201);
    assert.equal(createResponse.body.success, true);

    const createdStore = createResponse.body.data;

    assert.ok(createdStore.id);

    // Old list cache should be deleted.
    assert.equal(await getCache(listCacheKey), null);

    const freshResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(freshResponse.status, 200);

    assert.ok(
      freshResponse.body.data.some(
        (item) => item.id === createdStore.id
      )
    );
  });

  // TEST 4: List and detail cache invalidation after deactivate
  it("should invalidate store list and detail cache after deactivating a store", async () => {
    const cacheKey = detailCacheKey(secondStore.id);

    const listResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(listResponse.status, 200);
    assert.ok(await getCache(listCacheKey));

    const detailResponse = await request(app)
      .get(`/api/v1/stores/${secondStore.id}`);

    assert.equal(detailResponse.status, 200);
    assert.ok(await getCache(cacheKey));

    const deactivateResponse = await request(app)
      .delete(`/api/v1/stores/${secondStore.id}`);

    assert.equal(deactivateResponse.status, 200);
    assert.equal(deactivateResponse.body.success, true);
    assert.equal(deactivateResponse.body.data.status, "INACTIVE");

    // Both cache entries should be deleted.
    assert.equal(await getCache(listCacheKey), null);
    assert.equal(await getCache(cacheKey), null);

    const freshResponse = await request(app)
      .get("/api/v1/stores");

    assert.equal(freshResponse.status, 200);

    const deactivatedStore = freshResponse.body.data.find(
      (item) => item.id === secondStore.id
    );

    assert.equal(deactivatedStore.status, "INACTIVE");
  });

  // TEST 5: Redis TTL expiry
  it("should expire cached data after its TTL", async () => {
    const testKey = `test:cache:ttl:${randomUUID()}`;

    await setCache(
      testKey,
      { message: "Hello Redis" },
      1
    );

    const cachedData = await getCache(testKey);

    assert.deepEqual(cachedData, {
      message: "Hello Redis",
    });

    // Wait for the 1-second TTL to expire.
    await new Promise((resolve) => setTimeout(resolve, 1200));

    const expiredData = await getCache(testKey);

    assert.equal(expiredData, null);

    await deleteCache(testKey);
  });

  // TEST 6: Redis unavailable fallback
  it("should fetch stores from the database when Redis is unavailable", async () => {
    await disconnectRedis();

    try {
      const response = await request(app)
        .get(`/api/v1/stores/${store.id}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.id, store.id);
    } finally {
      await connectRedis();
    }
  });
});

function redisIsReady() {
  return redisClient.isReady;
}
