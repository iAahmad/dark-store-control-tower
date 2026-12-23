
import * as storeService from "./stores.service.js";

// CREATE STORE
export const createStore = async (req, res) => {
  const store = await storeService.createStore(req.body);

  res.status(201).json({
    success: true,
    message: "Store created successfully",
    data: store,
  });
};

// GET ALL STORES
export const getStores = async (req, res) => {
  const stores = await storeService.getStores();

  res.status(200).json({
    success: true,
    results: stores.length,
    data: stores,
  });
};

// GET STORE BY ID
export const getStoreById = async (req, res) => {
  const store = await storeService.getStoreById(req.params.id);

  res.status(200).json({
    success: true,
    data: store,
  });
};

// UPDATE STORE
export const updateStore = async (req, res) => {
  const store = await storeService.updateStore(
    req.params.id,
    req.body
  );

  res.status(200).json({
    success: true,
    message: "Store updated successfully",
    data: store,
  });
};

// DEACTIVATE STORE
export const deactivateStore = async (req, res) => {
  const store = await storeService.deactivateStore(req.params.id);

  res.status(200).json({
    success: true,
    message: "Store deactivated successfully",
    data: store,
  });
};
