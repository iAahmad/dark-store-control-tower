
import {
  createOrder,
  getOrder,
  getOrders,
  updateOrderStatus,
  cancelOrder,
  getOrderHistory,
} from "./order.service.js";

export const createOrderController = async (req, res) => {
  const order = await createOrder(req.body);

  res.status(201).json({
    success: true,
    message: "Order created successfully",
    data: order,
  });
};

export const getOrderController = async (req, res) => {
  const order = await getOrder(req.params.id);

  res.status(200).json({
    success: true,
    data: order,
  });
};

export const getOrdersController = async (req, res) => {
  const result = await getOrders(req.validatedQuery);

  res.status(200).json({
    success: true,
    data: result.orders,
    pagination: result.pagination,
  });
};

export const updateOrderStatusController = async (req, res) => {
  const order = await updateOrderStatus(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: "Order status updated successfully",
    data: order,
  });
};

export const cancelOrderController = async (req, res) => {
  const order = await cancelOrder(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: "Order cancelled successfully and inventory released",
    data: order,
  });
};

export const getOrderHistoryController = async (req, res) => {
  const history = await getOrderHistory(req.params.id);

  res.status(200).json({
    success: true,
    data: history,
  });
};
