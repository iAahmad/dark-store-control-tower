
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

describe("Orders API", () => {
  let organization;
  let user;
  let accessToken;

  let otherOrganization;
  let otherUser;
  let otherAccessToken;

  let city;
  let organizationCity;
  let store;
  let serviceZoneId;

  let product;
  let inventory;

  let concurrentProduct;
  let concurrentInventory;

  let createdOrderId;

  const uniqueId = randomUUID();
  const missingId = "00000000-0000-4000-8000-000000000000";

  const inventoryDetailCacheKey = (id) =>
    `inventory:detail:v1:${id}`;

  const storeInventoryCacheKey = (id) =>
    `inventory:store:v1:${id}`;

  const authenticatedRequest = {
    get: (path, token = accessToken) =>
      request(app)
        .get(path)
        .set("Authorization", `Bearer ${token}`),

    post: (path, token = accessToken) =>
      request(app)
        .post(path)
        .set("Authorization", `Bearer ${token}`),

    patch: (path, token = accessToken) =>
      request(app)
        .patch(path)
        .set("Authorization", `Bearer ${token}`),
  };

  const orderPayload = () => ({
    customerName: "Test Customer",
    customerPhone: "9876543210",
    deliveryAddress: "Test Market, Patna, Bihar",
    deliveryLatitude: 25.5941,
    deliveryLongitude: 85.1376,
    deliveryFee: 20,
    discount: 10,
    items: [
      {
        productId: product.id,
        quantity: 2,
      },
    ],
  });

  const createTestOrder = async (quantity = 1) => {
    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send({
        ...orderPayload(),
        items: [
          {
            productId: product.id,
            quantity,
          },
        ],
      });

    assert.equal(response.status, 201);

    return response.body.data;
  };

  before(async () => {
    await prisma.$connect();
    await connectRedis();

    organization = await prisma.organization.create({
      data: {
        name: `Order Test Org ${uniqueId}`,
        slug: `order-test-${uniqueId}`,
      },
    });

    user = await prisma.user.create({
      data: {
        organizationId: organization.id,
        name: "Order Test User",
        email: `order-user-${uniqueId}@example.com`,
        passwordHash: "test-password-hash",
        role: "OWNER",
        status: "ACTIVE",
      },
    });

    accessToken = await generateAccessToken(user);

    otherOrganization = await prisma.organization.create({
      data: {
        name: `Other Order Test Org ${uniqueId}`,
        slug: `other-order-test-${uniqueId}`,
      },
    });

    otherUser = await prisma.user.create({
      data: {
        organizationId: otherOrganization.id,
        name: "Other Order Test User",
        email: `other-order-user-${uniqueId}@example.com`,
        passwordHash: "test-password-hash",
        role: "OWNER",
        status: "ACTIVE",
      },
    });

    otherAccessToken = await generateAccessToken(otherUser);

    city = await prisma.city.create({
      data: {
        name: `Order Test City ${uniqueId}`,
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
        name: `Order Test Store ${uniqueId}`,
        code: `ORD-${uniqueId}`,
        address: "Test Market, Patna, Bihar",
        latitude: 25.5941,
        longitude: 85.1376,
        organizationCityId: organizationCity.id,
      },
    });

    const boundary =
      "POLYGON((85.08 25.55, 85.18 25.55, 85.18 25.65, 85.08 25.65, 85.08 25.55))";

    serviceZoneId = randomUUID();

    await prisma.$executeRaw`
      INSERT INTO service_zones (
        id,
        store_id,
        name,
        status,
        boundary,
        created_at,
        updated_at
      )
      VALUES (
        ${serviceZoneId}::uuid,
        ${store.id}::uuid,
        'Order Test Service Zone',
        'ACTIVE'::service_zone_status,
        ST_GeomFromText(${boundary}, 4326),
        NOW(),
        NOW()
      )
    `;

    product = await prisma.product.create({
      data: {
        organizationId: organization.id,
        sku: `ORD-SKU-${uniqueId}`,
        name: `Order Test Product ${uniqueId}`,
        unit: "PCS",
        price: 100,
        mrp: 150,
      },
    });

    inventory = await prisma.inventory.create({
      data: {
        storeId: store.id,
        productId: product.id,
        onHand: 20,
        reserved: 0,
        lowStockThreshold: 5,
      },
    });

    // Separate product for concurrent reservation testing.
    concurrentProduct = await prisma.product.create({
      data: {
        organizationId: organization.id,
        sku: `CONCURRENT-SKU-${uniqueId}`,
        name: `Concurrent Test Product ${uniqueId}`,
        unit: "PCS",
        price: 100,
        mrp: 150,
      },
    });

    concurrentInventory = await prisma.inventory.create({
      data: {
        storeId: store.id,
        productId: concurrentProduct.id,
        onHand: 10,
        reserved: 0,
        lowStockThreshold: 2,
      },
    });
  });

  after(async () => {
    if (organization) {
      await prisma.order.deleteMany({
        where: {
          organizationId: organization.id,
        },
      });
    }

    if (otherOrganization) {
      await prisma.order.deleteMany({
        where: {
          organizationId: otherOrganization.id,
        },
      });
    }

    if (inventory) {
      await deleteCache(
        inventoryDetailCacheKey(inventory.id),
        storeInventoryCacheKey(store.id)
      );

      await prisma.inventory.deleteMany({
        where: {
          id: inventory.id,
        },
      });
    }

    if (concurrentInventory) {
      await deleteCache(
        inventoryDetailCacheKey(concurrentInventory.id),
        storeInventoryCacheKey(store.id)
      );

      await prisma.inventory.deleteMany({
        where: {
          id: concurrentInventory.id,
        },
      });
    }

    if (serviceZoneId) {
      await prisma.$executeRaw`
        DELETE FROM service_zones
        WHERE id = ${serviceZoneId}::uuid
      `;
    }

    if (product) {
      await prisma.product.deleteMany({
        where: {
          id: product.id,
        },
      });
    }

    if (concurrentProduct) {
      await prisma.product.deleteMany({
        where: {
          id: concurrentProduct.id,
        },
      });
    }

    if (store) {
      await prisma.store.deleteMany({
        where: {
          id: store.id,
        },
      });
    }

    if (organizationCity) {
      await prisma.organizationCity.deleteMany({
        where: {
          id: organizationCity.id,
        },
      });
    }

    if (user) {
      await prisma.user.deleteMany({
        where: {
          id: user.id,
        },
      });
    }

    if (otherUser) {
      await prisma.user.deleteMany({
        where: {
          id: otherUser.id,
        },
      });
    }

    if (organization) {
      await prisma.organization.deleteMany({
        where: {
          id: organization.id,
        },
      });
    }

    if (otherOrganization) {
      await prisma.organization.deleteMany({
        where: {
          id: otherOrganization.id,
        },
      });
    }

    if (city) {
      await prisma.city.deleteMany({
        where: {
          id: city.id,
        },
      });
    }

    await disconnectRedis();
    await prisma.$disconnect();
  });

  // ============================================
  // AUTHENTICATION TESTS
  // ============================================

  it("should reject unauthenticated order requests", async () => {
    const response = await request(app)
      .get("/api/v1/orders");

    assert.equal(response.status, 401);
  });

  // ============================================
  // CREATE ORDER TESTS
  // ============================================

  it("should create an order successfully", async () => {
    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(orderPayload());

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);

    assert.ok(response.body.data.id);
    assert.ok(response.body.data.orderNumber);

    assert.equal(response.body.data.status, "PENDING");

    assert.equal(
      response.body.data.orderNumber.startsWith("ORD-"),
      true
    );

    assert.equal(
      response.body.data.organizationId,
      organization.id
    );

    createdOrderId = response.body.data.id;

    assert.ok(createdOrderId);
  });

  it("should ignore client supplied organizationId", async () => {
    const payload = {
      ...orderPayload(),
      organizationId: otherOrganization.id,
    };

    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(payload);

    assert.equal(response.status, 201);

    assert.equal(
      response.body.data.organizationId,
      organization.id
    );

    assert.notEqual(
      response.body.data.organizationId,
      otherOrganization.id
    );
  });

  it("should calculate order amounts correctly", async () => {
    const order = await prisma.order.findUnique({
      where: {
        id: createdOrderId,
      },
    });

    assert.ok(order);

    assert.equal(Number(order.subtotal), 200);
    assert.equal(Number(order.deliveryFee), 20);
    assert.equal(Number(order.discount), 10);
    assert.equal(Number(order.total), 210);
  });

  it("should reserve inventory after order creation", async () => {
    const updatedInventory = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    assert.equal(Number(updatedInventory.onHand), 20);
    assert.equal(Number(updatedInventory.reserved), 4);

    const available =
      Number(updatedInventory.onHand) -
      Number(updatedInventory.reserved);

    assert.equal(available, 16);
  });

  it("should save order item price snapshots", async () => {
    const order = await prisma.order.findUnique({
      where: {
        id: createdOrderId,
      },
      include: {
        items: true,
      },
    });

    assert.ok(order);
    assert.equal(order.items.length, 1);

    assert.equal(order.items[0].productId, product.id);
    assert.equal(order.items[0].quantity, 2);
    assert.equal(Number(order.items[0].unitPrice), 100);
    assert.equal(Number(order.items[0].totalPrice), 200);
    assert.equal(order.items[0].productName, product.name);
    assert.equal(order.items[0].sku, product.sku);
  });

  it("should reject duplicate products in an order", async () => {
    const payload = orderPayload();

    payload.items = [
      {
        productId: product.id,
        quantity: 1,
      },
      {
        productId: product.id,
        quantity: 2,
      },
    ];

    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(payload);

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should reject an order with invalid quantity", async () => {
    const payload = orderPayload();
    payload.items[0].quantity = 0;

    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(payload);

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
  });

  it("should reject an order with an invalid product ID", async () => {
    const payload = orderPayload();
    payload.items[0].productId = "invalid-id";

    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(payload);

    assert.equal(response.status, 400);
  });

  it("should reject an order when inventory is insufficient", async () => {
    const payload = orderPayload();
    payload.items[0].quantity = 19;

    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(payload);

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);
  });

  it("should rollback order creation when inventory reservation fails", async () => {
    const orderCountBefore = await prisma.order.count({
      where: {
        organizationId: organization.id,
      },
    });

    const inventoryBefore = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    const payload = orderPayload();
    payload.items[0].quantity = 100;

    const response = await authenticatedRequest
      .post("/api/v1/orders")
      .send(payload);

    assert.equal(response.status, 409);

    const orderCountAfter = await prisma.order.count({
      where: {
        organizationId: organization.id,
      },
    });

    const inventoryAfter = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    assert.equal(orderCountAfter, orderCountBefore);

    assert.equal(
      Number(inventoryAfter.reserved),
      Number(inventoryBefore.reserved)
    );
  });

  // ============================================
  // CONCURRENT INVENTORY RESERVATION TESTS
  // ============================================

  it("should prevent overselling during concurrent order creation", async () => {
    const createConcurrentOrder = () =>
      authenticatedRequest
        .post("/api/v1/orders")
        .send({
          ...orderPayload(),
          items: [
            {
              productId: concurrentProduct.id,
              quantity: 7,
            },
          ],
        });

    const responses = await Promise.all([
      createConcurrentOrder(),
      createConcurrentOrder(),
    ]);

    const successfulResponses = responses.filter(
      (response) => response.status === 201
    );

    const conflictResponses = responses.filter(
      (response) => response.status === 409
    );

    assert.equal(successfulResponses.length, 1);
    assert.equal(conflictResponses.length, 1);

    const updatedInventory = await prisma.inventory.findUnique({
      where: {
        id: concurrentInventory.id,
      },
    });

    assert.equal(Number(updatedInventory.onHand), 10);
    assert.equal(Number(updatedInventory.reserved), 7);

    const available =
      Number(updatedInventory.onHand) -
      Number(updatedInventory.reserved);

    assert.equal(available, 3);

    const orders = await prisma.order.findMany({
      where: {
        organizationId: organization.id,
        items: {
          some: {
            productId: concurrentProduct.id,
          },
        },
      },
      include: {
        items: true,
      },
    });

    assert.equal(orders.length, 1);
    assert.equal(orders[0].items.length, 1);
    assert.equal(orders[0].items[0].quantity, 7);
  });

  // ============================================
  // GET ORDER TESTS
  // ============================================

  it("should get an order by ID", async () => {
    const response = await authenticatedRequest
      .get(`/api/v1/orders/${createdOrderId}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.id, createdOrderId);

    assert.equal(
      response.body.data.orderNumber.startsWith("ORD-"),
      true
    );
  });

  it("should not allow another organization to get an order", async () => {
    const response = await authenticatedRequest
      .get(
        `/api/v1/orders/${createdOrderId}`,
        otherAccessToken
      );

    assert.equal(response.status, 404);
  });

  it("should reject an invalid order UUID", async () => {
    const response = await authenticatedRequest
      .get("/api/v1/orders/invalid-id");

    assert.equal(response.status, 400);
  });

  it("should return 404 for a nonexistent order", async () => {
    const response = await authenticatedRequest
      .get(`/api/v1/orders/${missingId}`);

    assert.equal(response.status, 404);
  });

  it("should get orders with pagination", async () => {
    const response = await authenticatedRequest
      .get("/api/v1/orders")
      .query({
        page: 1,
        limit: 10,
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(Array.isArray(response.body.data));

    assert.ok(
      response.body.data.some(
        (order) => order.id === createdOrderId
      )
    );

    assert.ok(response.body.pagination);

    assert.ok(
      response.body.data.every(
        (order) => order.organizationId === organization.id
      )
    );
  });

  it("should not allow another organization to list this organization's orders", async () => {
    const response = await authenticatedRequest
      .get("/api/v1/orders", otherAccessToken)
      .query({
        page: 1,
        limit: 100,
      });

    assert.equal(response.status, 200);

    assert.equal(
      response.body.data.some(
        (order) => order.id === createdOrderId
      ),
      false
    );
  });

  // ============================================
  // UPDATE ORDER STATUS TESTS
  // ============================================

  it("should update order status from PENDING to CONFIRMED", async () => {
    const order = await createTestOrder();

    const response = await authenticatedRequest
      .patch(`/api/v1/orders/${order.id}/status`)
      .send({
        status: "CONFIRMED",
        note: "Order confirmed by test",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "CONFIRMED");

    const history = await prisma.orderStatusHistory.findMany({
      where: {
        orderId: order.id,
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    assert.equal(history.length, 2);
    assert.equal(history[1].fromStatus, "PENDING");
    assert.equal(history[1].toStatus, "CONFIRMED");
    assert.equal(history[1].note, "Order confirmed by test");
  });

  it("should not allow another organization to update order status", async () => {
    const order = await createTestOrder();

    const response = await authenticatedRequest
      .patch(
        `/api/v1/orders/${order.id}/status`,
        otherAccessToken
      )
      .send({
        status: "CONFIRMED",
      });

    assert.equal(response.status, 404);

    const unchangedOrder = await prisma.order.findUnique({
      where: {
        id: order.id,
      },
    });

    assert.equal(unchangedOrder.status, "PENDING");
  });

  it("should allow the next valid status transition", async () => {
    const order = await createTestOrder();

    await authenticatedRequest
      .patch(`/api/v1/orders/${order.id}/status`)
      .send({
        status: "CONFIRMED",
      });

    const response = await authenticatedRequest
      .patch(`/api/v1/orders/${order.id}/status`)
      .send({
        status: "ALLOCATED",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, "ALLOCATED");
  });

  it("should reject an invalid order status transition", async () => {
    const order = await createTestOrder();

    const response = await authenticatedRequest
      .patch(`/api/v1/orders/${order.id}/status`)
      .send({
        status: "DELIVERED",
      });

    assert.equal(response.status, 409);
    assert.equal(response.body.success, false);

    const unchangedOrder = await prisma.order.findUnique({
      where: {
        id: order.id,
      },
    });

    assert.equal(unchangedOrder.status, "PENDING");
  });

  it("should reject an invalid status value", async () => {
    const order = await createTestOrder();

    const response = await authenticatedRequest
      .patch(`/api/v1/orders/${order.id}/status`)
      .send({
        status: "INVALID_STATUS",
      });

    assert.equal(response.status, 400);
  });

  it("should reject invalid order UUID for status update", async () => {
    const response = await authenticatedRequest
      .patch("/api/v1/orders/invalid-id/status")
      .send({
        status: "CONFIRMED",
      });

    assert.equal(response.status, 400);
  });

  // ============================================
  // ORDER HISTORY TESTS
  // ============================================

  it("should return order status history", async () => {
    const order = await createTestOrder();

    const response = await authenticatedRequest
      .get(`/api/v1/orders/${order.id}/history`);

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.ok(Array.isArray(response.body.data));

    assert.equal(response.body.data.length, 1);
    assert.equal(response.body.data[0].toStatus, "PENDING");
  });

  it("should not allow another organization to read order history", async () => {
    const order = await createTestOrder();

    const response = await authenticatedRequest
      .get(
        `/api/v1/orders/${order.id}/history`,
        otherAccessToken
      );

    assert.equal(response.status, 404);
  });

  it("should return 404 for nonexistent order history", async () => {
    const response = await authenticatedRequest
      .get(`/api/v1/orders/${missingId}/history`);

    assert.equal(response.status, 404);
  });

  // ============================================
  // CANCEL ORDER TESTS
  // ============================================

  it("should cancel an order and release reserved inventory", async () => {
    const order = await createTestOrder(1);

    const inventoryBefore = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    const response = await authenticatedRequest
      .post(`/api/v1/orders/${order.id}/cancel`)
      .send({
        note: "Customer requested cancellation",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.status, "CANCELLED");

    const inventoryAfter = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    assert.equal(
      Number(inventoryAfter.reserved),
      Number(inventoryBefore.reserved) - 1
    );

    assert.equal(
      Number(inventoryAfter.onHand),
      Number(inventoryBefore.onHand)
    );

    const history = await prisma.orderStatusHistory.findMany({
      where: {
        orderId: order.id,
      },
      orderBy: {
        createdAt: "asc",
      },
    });

    assert.equal(history.length, 2);
    assert.equal(history[1].fromStatus, "PENDING");
    assert.equal(history[1].toStatus, "CANCELLED");
    assert.equal(
      history[1].note,
      "Customer requested cancellation"
    );
  });

  it("should not allow another organization to cancel an order", async () => {
    const order = await createTestOrder(1);

    const inventoryBefore = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    const response = await authenticatedRequest
      .post(
        `/api/v1/orders/${order.id}/cancel`,
        otherAccessToken
      )
      .send({
        note: "Unauthorized cancellation attempt",
      });

    assert.equal(response.status, 404);

    const unchangedOrder = await prisma.order.findUnique({
      where: {
        id: order.id,
      },
    });

    const inventoryAfter = await prisma.inventory.findUnique({
      where: {
        id: inventory.id,
      },
    });

    assert.equal(unchangedOrder.status, "PENDING");

    assert.equal(
      Number(inventoryAfter.reserved),
      Number(inventoryBefore.reserved)
    );
  });

  it("should reject cancellation of a delivered order", async () => {
    const order = await createTestOrder();

    const statuses = [
      "CONFIRMED",
      "ALLOCATED",
      "PACKING",
      "READY_FOR_PICKUP",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ];

    for (const status of statuses) {
      const response = await authenticatedRequest
        .patch(`/api/v1/orders/${order.id}/status`)
        .send({
          status,
        });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.status, status);
    }

    const cancelResponse = await authenticatedRequest
      .post(`/api/v1/orders/${order.id}/cancel`)
      .send({});

    assert.equal(cancelResponse.status, 409);

    const unchangedOrder = await prisma.order.findUnique({
      where: {
        id: order.id,
      },
    });

    assert.equal(unchangedOrder.status, "DELIVERED");
  });

  // ============================================
  // ORDER INVENTORY CACHE INVALIDATION TESTS
  // ============================================

  it("should invalidate inventory caches after order creation", async () => {
    const detailKey = inventoryDetailCacheKey(inventory.id);
    const storeKey = storeInventoryCacheKey(store.id);

    await setCache(detailKey, {
      id: inventory.id,
      onHand: 20,
      reserved: 0,
    });

    await setCache(storeKey, [
      {
        id: inventory.id,
        productId: product.id,
        onHand: 20,
        reserved: 0,
      },
    ]);

    assert.ok(await getCache(detailKey));
    assert.ok(await getCache(storeKey));

    const order = await createTestOrder(1);

    assert.ok(order.id);

    assert.equal(await getCache(detailKey), null);
    assert.equal(await getCache(storeKey), null);
  });

  it("should invalidate inventory caches after order cancellation", async () => {
    const detailKey = inventoryDetailCacheKey(inventory.id);
    const storeKey = storeInventoryCacheKey(store.id);

    const order = await createTestOrder(1);

    assert.ok(order.id);

    await setCache(detailKey, {
      id: inventory.id,
      onHand: 20,
      reserved: 1,
    });

    await setCache(storeKey, [
      {
        id: inventory.id,
        productId: product.id,
        onHand: 20,
        reserved: 1,
      },
    ]);

    assert.ok(await getCache(detailKey));
    assert.ok(await getCache(storeKey));

    const response = await authenticatedRequest
      .post(`/api/v1/orders/${order.id}/cancel`)
      .send({
        note: "Testing inventory cache invalidation",
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, "CANCELLED");

    assert.equal(await getCache(detailKey), null);
    assert.equal(await getCache(storeKey), null);
  });
});
