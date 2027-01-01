
import { randomUUID } from "node:crypto";

import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";
import { invalidateInventoryCache } from "../inventory/inventory.cache.js";
import { emitToOrganization } from "../../sockets/index.js";

const getAmountInPaise = (amount) =>
  Math.round(Number(amount) * 100);

const formatAmount = (amount) =>
  (amount / 100).toFixed(2);

const generateOrderNumber = () => {
  const date = new Date()
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");

  const uniqueId = randomUUID()
    .slice(0, 8)
    .toUpperCase();

  return `ORD-${date}-${uniqueId}`;
};

const allowedTransitions = {
  PENDING: ["CONFIRMED"],
  CONFIRMED: ["ALLOCATED"],
  ALLOCATED: ["PACKING"],
  PACKING: ["READY_FOR_PICKUP"],
  READY_FOR_PICKUP: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

const getLockedOrder = async (
  tx,
  orderId,
  organizationId
) => {
  const orders = await tx.$queryRaw`
    SELECT id, status, store_id AS "storeId"
    FROM orders
    WHERE id = ${orderId}::uuid
      AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `;

  if (!orders.length) {
    throw new AppError("Order not found", 404);
  }

  return orders[0];
};

const findEligibleStores = async (
  tx,
  organizationId,
  latitude,
  longitude,
  items
) => {
  const requestedItems = JSON.stringify(items);

  return tx.$queryRaw`
    WITH requested_items AS (
      SELECT *
      FROM jsonb_to_recordset(${requestedItems}::jsonb)
      AS item("productId" UUID, quantity INTEGER)
    )
    SELECT
      s.id AS "storeId",
      s.name AS "storeName",
      s.code AS "storeCode",
      s.address AS "storeAddress",
      s.latitude,
      s.longitude,
      ST_DistanceSphere(
        ST_MakePoint(s.longitude, s.latitude),
        ST_MakePoint(${longitude}, ${latitude})
      ) AS distance
    FROM stores s
    INNER JOIN organization_cities oc
      ON oc.id = s.organization_city_id
    WHERE
      oc.organization_id = ${organizationId}::uuid
      AND s.status = 'ACTIVE'::store_status
      AND EXISTS (
        SELECT 1
        FROM service_zones z
        WHERE
          z.store_id = s.id
          AND z.status = 'ACTIVE'::service_zone_status
          AND z.boundary IS NOT NULL
          AND ST_Covers(
            z.boundary,
            ST_SetSRID(
              ST_MakePoint(${longitude}, ${latitude}),
              4326
            )
          )
      )
      AND NOT EXISTS (
        SELECT 1
        FROM requested_items ri
        LEFT JOIN inventories i
          ON i.store_id = s.id
          AND i.product_id = ri."productId"
        WHERE
          i.id IS NULL
          OR i.on_hand - i.reserved < ri.quantity
      )
    ORDER BY distance ASC
  `;
};

export const createOrder = async (
  data,
  organizationId
) => {
  const {
    customerName,
    customerPhone,
    deliveryAddress,
    deliveryLatitude,
    deliveryLongitude,
    deliveryFee = 0,
    discount = 0,
    items,
  } = data;

  if (!organizationId) {
    throw new AppError("Organization context required", 401);
  }

  const productIds = [
    ...new Set(items.map((item) => item.productId)),
  ];

  if (productIds.length !== items.length) {
    throw new AppError(
      "Duplicate products are not allowed in an order",
      400
    );
  }

  const feeInPaise = getAmountInPaise(deliveryFee);
  const discountInPaise = getAmountInPaise(discount);

  if (feeInPaise < 0 || discountInPaise < 0) {
    throw new AppError(
      "Delivery fee and discount cannot be negative",
      400
    );
  }

  const result = await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        status: true,
      },
    });

    if (
      !organization ||
      organization.status !== "ACTIVE"
    ) {
      throw new AppError(
        "Organization not found or inactive",
        404
      );
    }

    const products = await tx.product.findMany({
      where: {
        id: { in: productIds },
        organizationId,
        status: "ACTIVE",
      },
      select: {
        id: true,
        name: true,
        sku: true,
        unit: true,
        price: true,
      },
    });

    if (products.length !== productIds.length) {
      throw new AppError(
        "One or more products were not found or are inactive",
        404
      );
    }

    const eligibleStores = await findEligibleStores(
      tx,
      organizationId,
      deliveryLatitude,
      deliveryLongitude,
      items
    );

    if (!eligibleStores.length) {
      throw new AppError(
        "No serviceable store has sufficient stock for all requested products",
        409
      );
    }

    const selectedStore = eligibleStores[0];
    const storeId = selectedStore.storeId;

    const productMap = new Map(
      products.map((product) => [
        product.id,
        product,
      ])
    );

    const orderItems = items.map((item) => {
      const product = productMap.get(item.productId);
      const unitPrice = getAmountInPaise(product.price);
      const totalPrice = unitPrice * item.quantity;

      return {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        unit: product.unit,
        quantity: item.quantity,
        unitPrice: formatAmount(unitPrice),
        totalPrice: formatAmount(totalPrice),
      };
    });

    const subtotalInPaise = orderItems.reduce(
      (total, item) =>
        total + getAmountInPaise(item.totalPrice),
      0
    );

    if (discountInPaise > subtotalInPaise) {
      throw new AppError(
        "Discount cannot be greater than the subtotal",
        400
      );
    }

    const totalInPaise =
      subtotalInPaise +
      feeInPaise -
      discountInPaise;

    const sortedItems = [...items].sort((a, b) =>
      a.productId.localeCompare(b.productId)
    );

    for (const item of sortedItems) {
      const updatedRows = await tx.$executeRaw`
        UPDATE inventories
        SET
          reserved = reserved + ${item.quantity},
          updated_at = NOW()
        WHERE
          store_id = ${storeId}::uuid
          AND product_id = ${item.productId}::uuid
          AND on_hand - reserved >= ${item.quantity}
      `;

      if (updatedRows !== 1) {
        throw new AppError(
          "Inventory changed during order placement. Please try again.",
          409
        );
      }
    }

    const order = await tx.order.create({
      data: {
        organizationId,
        storeId,
        orderNumber: generateOrderNumber(),
        customerName,
        customerPhone,
        deliveryAddress,
        deliveryLatitude,
        deliveryLongitude,
        subtotal: formatAmount(subtotalInPaise),
        deliveryFee: formatAmount(feeInPaise),
        discount: formatAmount(discountInPaise),
        total: formatAmount(totalInPaise),
        items: {
          create: orderItems,
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "PENDING",
            note: "Order created",
          },
        },
      },
      include: {
        items: true,
        store: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    const affectedInventory = await tx.inventory.findMany({
      where: {
        storeId,
        productId: {
          in: productIds,
        },
      },
      select: {
        id: true,
      },
    });

    return {
      order,
      inventoryIds: affectedInventory.map(
        (item) => item.id
      ),
      storeId,
    };
  });

  await invalidateInventoryCache({
    inventoryIds: result.inventoryIds,
    storeIds: [result.storeId],
  });

  emitToOrganization(organizationId, "order:created", {
    orderId: result.order.id,
    orderNumber: result.order.orderNumber,
    status: result.order.status,
    storeId: result.storeId,
    total: result.order.total,
    createdAt: result.order.createdAt,
  });

  return result.order;
};

export const getOrder = async (
  id,
  organizationId
) => {
  const order = await prisma.order.findFirst({
    where: {
      id,
      organizationId,
    },
    include: {
      items: true,
      store: {
        select: {
          id: true,
          name: true,
          code: true,
        },
      },
    },
  });

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  return order;
};

export const getOrders = async (
  {
    storeId,
    status,
    page = 1,
    limit = 20,
  },
  organizationId
) => {
  const where = {
    organizationId,
    ...(storeId && { storeId }),
    ...(status && { status }),
  };

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        items: true,
        store: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
      skip: (page - 1) * limit,
      take: limit,
    }),

    prisma.order.count({ where }),
  ]);

  return {
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const updateOrderStatus = async (
  orderId,
  { status, note },
  organizationId
) => {
  const result = await prisma.$transaction(async (tx) => {
    const currentOrder = await getLockedOrder(
      tx,
      orderId,
      organizationId
    );

    const previousStatus = currentOrder.status;

    const allowedStatuses =
      allowedTransitions[previousStatus] ?? [];

    if (!allowedStatuses.includes(status)) {
      throw new AppError(
        `Order cannot move from ${previousStatus} to ${status}`,
        409
      );
    }

    const updatedOrder = await tx.order.update({
      where: {
        id: orderId,
      },
      data: {
        status,
      },
      include: {
        items: true,
        store: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: previousStatus,
        toStatus: status,
        note: note ?? null,
      },
    });

    return {
      order: updatedOrder,
      previousStatus,
    };
  });

  emitToOrganization(
    organizationId,
    "order:status-updated",
    {
      orderId: result.order.id,
      orderNumber: result.order.orderNumber,
      previousStatus: result.previousStatus,
      status: result.order.status,
      updatedAt: result.order.updatedAt,
    }
  );

  return result.order;
};

export const cancelOrder = async (
  orderId,
  { note } = {},
  organizationId
) => {
  const result = await prisma.$transaction(async (tx) => {
    const currentOrder = await getLockedOrder(
      tx,
      orderId,
      organizationId
    );

    if (
      ["DELIVERED", "CANCELLED"].includes(
        currentOrder.status
      )
    ) {
      throw new AppError(
        `Order with status ${currentOrder.status} cannot be cancelled`,
        409
      );
    }

    if (!currentOrder.storeId) {
      throw new AppError(
        "Cannot release inventory because this order has no assigned store",
        409
      );
    }

    const orderItems = await tx.orderItem.findMany({
      where: {
        orderId,
      },
      select: {
        productId: true,
        quantity: true,
      },
    });

    const sortedItems = [...orderItems].sort((a, b) =>
      a.productId.localeCompare(b.productId)
    );

    for (const item of sortedItems) {
      const updatedRows = await tx.$executeRaw`
        UPDATE inventories
        SET
          reserved = reserved - ${item.quantity},
          updated_at = NOW()
        WHERE
          store_id = ${currentOrder.storeId}::uuid
          AND product_id = ${item.productId}::uuid
          AND reserved >= ${item.quantity}
      `;

      if (updatedRows !== 1) {
        throw new AppError(
          `Unable to release reserved inventory for product ${item.productId}`,
          409
        );
      }
    }

    const updatedOrder = await tx.order.update({
      where: {
        id: orderId,
      },
      data: {
        status: "CANCELLED",
      },
      include: {
        items: true,
        store: {
          select: {
            id: true,
            name: true,
            code: true,
          },
        },
      },
    });

    await tx.orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: currentOrder.status,
        toStatus: "CANCELLED",
        note: note ?? "Order cancelled",
      },
    });

    const affectedInventory = await tx.inventory.findMany({
      where: {
        storeId: currentOrder.storeId,
        productId: {
          in: orderItems.map((item) => item.productId),
        },
      },
      select: {
        id: true,
      },
    });

    return {
      order: updatedOrder,
      inventoryIds: affectedInventory.map(
        (item) => item.id
      ),
      storeId: currentOrder.storeId,
    };
  });

  await invalidateInventoryCache({
    inventoryIds: result.inventoryIds,
    storeIds: [result.storeId],
  });

  emitToOrganization(organizationId, "order:cancelled", {
    orderId: result.order.id,
    orderNumber: result.order.orderNumber,
    status: result.order.status,
    storeId: result.storeId,
    cancelledAt: result.order.updatedAt,
  });

  return result.order;
};

export const getOrderHistory = async (
  orderId,
  organizationId
) => {
  const order = await prisma.order.findFirst({
    where: {
      id: orderId,
      organizationId,
    },
    select: {
      id: true,
    },
  });

  if (!order) {
    throw new AppError("Order not found", 404);
  }

  return prisma.orderStatusHistory.findMany({
    where: {
      orderId,
    },
    orderBy: {
      createdAt: "asc",
    },
  });
};
