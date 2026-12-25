
import {
  createInventory,
  getInventory,
  getStoreInventory,
  updateInventory,
  reserveStock,
  releaseStock,
} from "./inventory.service.js";

export const createInventoryController = async (req, res) => {
  const inventory = await createInventory(req.body);

  res.status(201).json({
    success: true,
    message: "Inventory created successfully",
    data: inventory,
  });
};

export const getInventoryController = async (req, res) => {
  const inventory = await getInventory(req.params.id);

  res.status(200).json({
    success: true,
    data: inventory,
  });
};

export const getStoreInventoryController = async (req, res) => {
  const inventory = await getStoreInventory(req.params.storeId);

  res.status(200).json({
    success: true,
    results: inventory.length,
    data: inventory,
  });
};

export const updateInventoryController = async (req, res) => {
  const inventory = await updateInventory(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: "Inventory updated successfully",
    data: inventory,
  });
};

export const reserveStockController = async (req, res) => {
  const inventory = await reserveStock(
    req.params.id,
    req.body.quantity
  );

  res.status(200).json({
    success: true,
    message: "Stock reserved successfully",
    data: inventory,
  });
};

export const releaseStockController = async (req, res) => {
  const inventory = await releaseStock(
    req.params.id,
    req.body.quantity
  );

  res.status(200).json({
    success: true,
    message: "Stock released successfully",
    data: inventory,
  });
};
