import express from "express";
import {
    getAccountLedgersController,
    getLedgerByIdController,
    getLedgersController
} from "../controllers/ledger.controllers.js";
import { authMiddleware } from "../middlewares/auth.middlewares.js";
const router = express.Router();
router.use(authMiddleware);
/**
 * - Get All User Ledger Entries API
 * - GET /api/v1/ledgers
 * @query { accountId?, type?, page?, limit? }
 */
router.get("/", getLedgersController);
/**
 * - Get Ledger Entries by Account API
 * - GET /api/v1/ledgers/account/:accountId
 * @query { page?, limit? }
 */
router.get("/account/:accountId", getAccountLedgersController);
/**
 * - Get Single Ledger Entry API
 * - GET /api/v1/ledgers/:ledgerId
 */
router.get("/:ledgerId", getLedgerByIdController);
export default router;
