
import { prisma } from "../../config/prisma.js";
import AppError from "../../utils/AppError.js";
import {
  getCache,
  setCache,
} from "../../utils/cache.js";
import {
  inventoryDetailCacheKey,
  storeInventoryCacheKey,
  invalidateInventoryCache,
} from "./inventory.cache.js";

const CACHE_TTL = 30;

export const createInventory = async (data) => {
  const [store, product] = await Promise.all([
    prisma.store.findUnique({
      where: { id: data.storeId },
      select: { id: true, status: true },
    }),
    prisma.product.findUnique({
      where: { id: data.productId },
      select: { id: true, status: true },
    }),
  ]);

  if (!store || store.status !== "ACTIVE") {
    throw new AppError("Store not found or inactive", 404);
  }

  if (!product || product.status !== "ACTIVE") {
    throw new AppError("Product not found or inactive", 404);
  }

  try {
    const inventory = await prisma.inventory.create({
      data: {
        storeId: data.storeId,
        productId: data.productId,
        onHand: data.onHand,
        lowStockThreshold: data.lowStockThreshold,
      },
      include: {
        product: {
          select: { id: true, sku: true, name: true },
        },
        store: {
          select: { id: true, name: true, code: true },
        },
      },
    });

    await invalidateInventoryCache({
      inventoryIds: [inventory.id],
      storeIds: [inventory.storeId],
    });

    return inventory;
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "Inventory already exists for this product and store",
        409
      );
    }
    throw error;
  }
};

export const getInventory = async (id) => {
  const cacheKey = inventoryDetailCacheKey(id);

  const cachedInventory = await getCache(cacheKey);

  if (cachedInventory !== null) {
    return cachedInventory;
  }

  const inventory = await prisma.inventory.findUnique({
    where: { id },
    include: {
      product: {
        select: { id: true, sku: true, name: true, price: true },
      },
      store: {
        select: { id: true, name: true, code: true },
      },
    },
  });

  if (!inventory) {
    throw new AppError("Inventory not found", 404);
  }

  const result = {
    ...inventory,
    available: inventory.onHand - inventory.reserved,
  };

  await setCache(cacheKey, result, CACHE_TTL);

  return result;
};

export const getStoreInventory = async (storeId) => {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true },
  });

  if (!store) {
    throw new AppError("Store not found", 404);
  }

  const cacheKey = storeInventoryCacheKey(storeId);

  const cachedInventory = await getCache(cacheKey);

  if (cachedInventory !== null) {
    return cachedInventory;
  }

  const inventory = await prisma.inventory.findMany({
    where: { storeId },
    include: {
      product: {
        select: {
          id: true,
          sku: true,
          name: true,
          price: true,
          status: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const result = inventory.map((item) => {
    const available = item.onHand - item.reserved;

    return {
      ...item,
      available,
      isLowStock: available <= item.lowStockThreshold,
    };
  });

  await setCache(cacheKey, result, CACHE_TTL);

  return result;
};

export const updateInventory = async (id, data) => {
  const updated = await prisma.$executeRaw`
    UPDATE inventories
    SET on_hand = ${data.onHand},
        low_stock_threshold = COALESCE(
          ${data.lowStockThreshold ?? null},
          low_stock_threshold
        ),
        updated_at = NOW()
    WHERE id = ${id}::uuid
      AND reserved <= ${data.onHand}
  `;

  if (updated === 0) {
    const inventory = await prisma.inventory.findUnique({
      where: { id },
      select: { id: true, reserved: true },
    });

    if (!inventory) {
      throw new AppError("Inventory not found", 404);
    }

    throw new AppError(
      "Stock cannot be lower than the reserved quantity",
      400
    );
  }

  const updatedInventory = await prisma.inventory.findUnique({
    where: { id },
  });

  await invalidateInventoryCache({
    inventoryIds: [id],
    storeIds: [updatedInventory.storeId],
  });

  return updatedInventory;
};

export const reserveStock = async (id, quantity) => {
  const updated = await prisma.$executeRaw`
    UPDATE inventories
    SET reserved = reserved + ${quantity},
        updated_at = NOW()
    WHERE id = ${id}::uuid
      AND on_hand - reserved >= ${quantity}
  `;

  if (updated === 0) {
    const inventory = await prisma.inventory.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!inventory) {
      throw new AppError("Inventory not found", 404);
    }

    throw new AppError("Insufficient available stock", 409);
  }

  const inventory = await prisma.inventory.findUnique({
    where: { id },
    select: { id: true, storeId: true },
  });

  await invalidateInventoryCache({
    inventoryIds: [id],
    storeIds: [inventory.storeId],
  });

  return getInventory(id);
};

export const releaseStock = async (id, quantity) => {
  const updated = await prisma.$executeRaw`
    UPDATE inventories
    SET reserved = reserved - ${quantity},
        updated_at = NOW()
    WHERE id = ${id}::uuid
      AND reserved >= ${quantity}
  `;

  if (updated === 0) {
    const inventory = await prisma.inventory.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!inventory) {
      throw new AppError("Inventory not found", 404);
    }

    throw new AppError(
      "Release quantity exceeds reserved stock",
      400
    );
  }

  const inventory = await prisma.inventory.findUnique({
    where: { id },
    select: { id: true, storeId: true },
  });

  await invalidateInventoryCache({
    inventoryIds: [id],
    storeIds: [inventory.storeId],
  });

  return getInventory(id);
};
