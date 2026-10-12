import express from "express";
import { getAllOrders, getOrderById, updateOrderStatus } from "../controllers/adminOrderController.js";
import { protect, admin } from "../middleware/authMiddleware.js";

const router = express.Router();

// Get all orders
router.get("/", protect, admin, getAllOrders);

// Get single order by ID
router.get("/:id", protect, admin, getOrderById);

// Update order status
router.put("/:id/status", protect, admin, updateOrderStatus);

export default router;