import express from "express";
import {
    changePasswordController,
    getMeController,
    loginController,
    logoutController,
    registerController,
    updateMeController
} from "../controllers/auth.controllers.js";
import { authMiddleware } from "../middlewares/auth.middlewares.js";
const router = express.Router();
/**
 * - User Register API
 * - POST /api/v1/auth/register
 * @body { name, email, password }
 */
router.post("/register", registerController);
/**
 * - User Login API
 * - POST /api/v1/auth/login
 * @body { email, password }
 */
router.post("/login", loginController);
/**
 * - User Logout API
 * - POST /api/v1/auth/logout
 */
router.post("/logout", logoutController);
/**
 * - Get Current Authenticated User API
 * - GET /api/v1/auth/me
 */
router.get("/me", authMiddleware, getMeController);
/**
 * - Update Display Name API
 * - PATCH /api/v1/auth/me
 * @body { name }
 */
router.patch("/me", authMiddleware, updateMeController);
/**
 * - Change Password API (revokes all earlier sessions, returns a fresh token)
 * - POST /api/v1/auth/change-password
 * @body { currentPassword, newPassword }
 */
router.post("/change-password", authMiddleware, changePasswordController);
export default router;
