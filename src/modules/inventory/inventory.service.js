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

const inventoryInclude = {
  product: {
    select: {
      id: true,
      sku: true,
      name: true,
      price: true,
    },
  },
  store: {
    select: {
      id: true,
      name: true,
      code: true,
    },
  },
};

const findInventoryInOrganization = (id, organizationId) => {
  return prisma.inventory.findFirst({
    where: {
      id,
      store: {
        organizationCity: {
          organizationId,
        },
      },
      product: {
        organizationId,
      },
    },
  });
};

export const createInventory = async (data, organizationId) => {
  const [store, product] = await Promise.all([
    prisma.store.findFirst({
      where: {
        id: data.storeId,
        organizationCity: {
          organizationId,
        },
      },
      select: {
        id: true,
        status: true,
      },
    }),

    prisma.product.findFirst({
      where: {
        id: data.productId,
        organizationId,
      },
      select: {
        id: true,
        status: true,
      },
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
      include: inventoryInclude,
    });

    await invalidateInventoryCache({
      inventoryIds: [inventory.id],
      storeIds: [inventory.storeId],
    });

    return {
      ...inventory,
      available: inventory.onHand - inventory.reserved,
    };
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

export const getInventory = async (id, organizationId) => {
  const inventory = await findInventoryInOrganization(
    id,
    organizationId
  );

  if (!inventory) {
    throw new AppError("Inventory not found", 404);
  }

  const cacheKey = inventoryDetailCacheKey(id);
  const cachedInventory = await getCache(cacheKey);

  if (cachedInventory !== null) {
    return cachedInventory;
  }

  const inventoryWithDetails = await prisma.inventory.findFirst({
    where: {
      id,
      store: {
        organizationCity: {
          organizationId,
        },
      },
      product: {
        organizationId,
      },
    },
    include: inventoryInclude,
  });

  if (!inventoryWithDetails) {
    throw new AppError("Inventory not found", 404);
  }

  const result = {
    ...inventoryWithDetails,
    available:
      inventoryWithDetails.onHand - inventoryWithDetails.reserved,
  };

  await setCache(cacheKey, result, CACHE_TTL);

  return result;
};

export const getStoreInventory = async (storeId, organizationId) => {
  const store = await prisma.store.findFirst({
    where: {
      id: storeId,
      organizationCity: {
        organizationId,
      },
    },
    select: {
      id: true,
    },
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
    where: {
      storeId,
      product: {
        organizationId,
      },
    },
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
    orderBy: {
      updatedAt: "desc",
    },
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

export const updateInventory = async (
  id,
  data,
  organizationId
) => {
    const updated = await prisma.$executeRaw`
    UPDATE inventories AS i
    SET
      on_hand = ${data.onHand},
      low_stock_threshold = COALESCE(
        ${data.lowStockThreshold ?? null},
        i.low_stock_threshold
      ),
      updated_at = NOW()
    FROM stores AS s, organization_cities AS oc, products AS p
    WHERE i.id = ${id}::uuid
      AND s.id = i.store_id
      AND oc.id = s.organization_city_id
      AND p.id = i.product_id
      AND oc.organization_id = ${organizationId}::uuid
      AND p.organization_id = ${organizationId}::uuid
      AND i.reserved <= ${data.onHand}
  `;

  if (updated === 0) {
    const inventory = await findInventoryInOrganization(
      id,
      organizationId
    );

    if (!inventory) {
      throw new AppError("Inventory not found", 404);
    }

    throw new AppError(
      "Stock cannot be lower than the reserved quantity",
      400
    );
  }

  const updatedInventory = await prisma.inventory.findFirst({
    where: {
      id,
      store: {
        organizationCity: {
          organizationId,
        },
      },
      product: {
        organizationId,
      },
    },
    include: inventoryInclude,
  });

  if (!updatedInventory) {
    throw new AppError("Inventory not found", 404);
  }

  await invalidateInventoryCache({
    inventoryIds: [id],
    storeIds: [updatedInventory.storeId],
  });

  return {
    ...updatedInventory,
    available:
      updatedInventory.onHand - updatedInventory.reserved,
  };
};

export const reserveStock = async (
  id,
  quantity,
  organizationId
) => {
  const updated = await prisma.$executeRaw`
    UPDATE inventories AS i
    SET
      reserved = i.reserved + ${quantity},
      updated_at = NOW()
    FROM stores AS s, organization_cities AS oc, products AS p
    WHERE i.id = ${id}::uuid
      AND s.id = i.store_id
      AND oc.id = s.organization_city_id
      AND p.id = i.product_id
      AND oc.organization_id = ${organizationId}::uuid
      AND p.organization_id = ${organizationId}::uuid
      AND i.on_hand - i.reserved >= ${quantity}
  `;

  if (updated === 0) {
    const inventory = await findInventoryInOrganization(
      id,
      organizationId
    );

    if (!inventory) {
      throw new AppError("Inventory not found", 404);
    }

    throw new AppError("Insufficient available stock", 409);
  }

  const inventory = await findInventoryInOrganization(
    id,
    organizationId
  );

  if (!inventory) {
    throw new AppError("Inventory not found", 404);
  }

  await invalidateInventoryCache({
    inventoryIds: [id],
    storeIds: [inventory.storeId],
  });

  return getInventory(id, organizationId);
};

export const releaseStock = async (
  id,
  quantity,
  organizationId
) => {
  const updated = await prisma.$executeRaw`
    UPDATE inventories AS i
    SET
      reserved = i.reserved - ${quantity},
      updated_at = NOW()
    FROM stores AS s, organization_cities AS oc, products AS p
    WHERE i.id = ${id}::uuid
      AND s.id = i.store_id
      AND oc.id = s.organization_city_id
      AND p.id = i.product_id
      AND oc.organization_id = ${organizationId}::uuid
      AND p.organization_id = ${organizationId}::uuid
      AND i.reserved >= ${quantity}
  `;

  if (updated === 0) {
    const inventory = await findInventoryInOrganization(
      id,
      organizationId
    );

    if (!inventory) {
      throw new AppError("Inventory not found", 404);
    }

    throw new AppError(
      "Release quantity exceeds reserved stock",
      400
    );
  }

  const inventory = await findInventoryInOrganization(
    id,
    organizationId
  );

  if (!inventory) {
    throw new AppError("Inventory not found", 404);
  }

  await invalidateInventoryCache({
    inventoryIds: [id],
    storeIds: [inventory.storeId],
  });

  return getInventory(id, organizationId);
};
