import express from "express";
import {
    addFundsController,
    createAccountController,
    deleteAccountController,
    getAccountByIdController,
    getAccountsController,
    updateAccountController
} from "../controllers/account.controllers.js";
import { authMiddleware } from "../middlewares/auth.middlewares.js";
const router = express.Router();
router.use(authMiddleware);
/**
 * - Create Account API
 * - POST /api/v1/accounts
 * @body { source, name, initialBalance? }
 */
router.post("/", createAccountController);
/**
 * - Get All User Accounts & Balances API
 * - GET /api/v1/accounts
 */
router.get("/", getAccountsController);
/**
 * - Get Single Account & Balance API
 * - GET /api/v1/accounts/:accountId
 */
router.get("/:accountId", getAccountByIdController);
/**
 * - Add Funds to Account API
 * - POST /api/v1/accounts/:accountId/add-funds
 * @body { amount, details?, category?, paymentMethod? }
 */
router.post("/:accountId/add-funds", addFundsController);
/**
 * - Rename Account API
 * - PATCH /api/v1/accounts/:accountId
 * @body { name }
 */
router.patch("/:accountId", updateAccountController);
/**
 * - Delete Unused Account API (only when the source has no transactions / ledger entries)
 * - DELETE /api/v1/accounts/:accountId
 */
router.delete("/:accountId", deleteAccountController);
export default router;
