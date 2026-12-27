
import {
  before,
  after,
  test,
} from "node:test";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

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

const testPrefix = `test:cache:${randomUUID()}`;

before(async () => {
  await connectRedis();
});

after(async () => {
  await deleteCache(
    `${testPrefix}:user`,
    `${testPrefix}:first`,
    `${testPrefix}:second`,
    `${testPrefix}:expiry`
  );

  await disconnectRedis();
});

// Existing Redis cache tests

test("Redis cache operations", async (t) => {
  await t.test("should save and retrieve data", async () => {
    const key = `${testPrefix}:user`;

    const user = {
      id: "user-101",
      name: "Ahmad",
      role: "developer",
    };

    const saved = await setCache(key, user);

    assert.equal(saved, true);

    const cachedUser = await getCache(key);

    assert.deepEqual(cachedUser, user);
  });

  await t.test("should return null for missing key", async () => {
    const result = await getCache(`${testPrefix}:missing`);

    assert.equal(result, null);
  });

  await t.test("should delete multiple cache keys", async () => {
    const firstKey = `${testPrefix}:first`;
    const secondKey = `${testPrefix}:second`;

    await setCache(firstKey, { value: 1 });
    await setCache(secondKey, { value: 2 });

    const deleted = await deleteCache(firstKey, secondKey);

    assert.equal(deleted, true);
    assert.equal(await getCache(firstKey), null);
    assert.equal(await getCache(secondKey), null);
  });

  await t.test("should expire data after TTL", async () => {
    const key = `${testPrefix}:expiry`;

    await setCache(key, { value: "temporary" }, 1);

    assert.deepEqual(
      await getCache(key),
      { value: "temporary" }
    );

    await new Promise((resolve) => setTimeout(resolve, 1500));

    assert.equal(await getCache(key), null);
  });
});

// Redis failure handling tests

test("Redis failure handling", async (t) => {
  await t.test("should return null when Redis GET fails", async (t) => {
    t.mock.method(redisClient, "get", async () => {
      throw new Error("Simulated Redis GET failure");
    });

    const result = await getCache("test:failure:get");

    assert.equal(result, null);
  });

  await t.test("should return false when Redis SET fails", async (t) => {
    t.mock.method(redisClient, "set", async () => {
      throw new Error("Simulated Redis SET failure");
    });

    const result = await setCache(
      "test:failure:set",
      { value: 1 }
    );

    assert.equal(result, false);
  });

  await t.test("should return false when Redis DELETE fails", async (t) => {
    t.mock.method(redisClient, "del", async () => {
      throw new Error("Simulated Redis DELETE failure");
    });

    const result = await deleteCache("test:failure:delete");

    assert.equal(result, false);
  });
});
