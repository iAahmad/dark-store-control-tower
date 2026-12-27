
import { deleteCache } from "../../utils/cache.js";

export const inventoryDetailCacheKey = (id) =>
  `inventory:detail:v1:${id}`;

export const storeInventoryCacheKey = (storeId) =>
  `inventory:store:v1:${storeId}`;

export const invalidateInventoryCache = async ({
  inventoryIds = [],
  storeIds = [],
} = {}) => {
  const keys = [
    ...inventoryIds.map(inventoryDetailCacheKey),
    ...storeIds.map(storeInventoryCacheKey),
  ];

  const uniqueKeys = [...new Set(keys)];

  if (uniqueKeys.length === 0) return;

  await deleteCache(...uniqueKeys);
};
