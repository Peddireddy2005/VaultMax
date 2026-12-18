import express from "express";
import {
    createBorrowLendController,
    deleteBorrowLendRecordController,
    freeBorrowLendController,
    getAllPersonBalancesController,
    getBorrowLendRecordsController,
    getPersonBalanceController,
    settleBorrowLendController
} from "../controllers/borrow-lend.controllers.js";
import { authMiddleware } from "../middlewares/auth.middlewares.js";
const router = express.Router();
router.use(authMiddleware);
/**
 * - Create Borrow or Lend Record API
 * - POST /api/v1/borrow-lend
 * @body { name, type, amount, details?, accountId?, paymentMethod? }
 */
router.post("/", createBorrowLendController);
/**
 * - Get Borrow/Lend History Records API
 * - GET /api/v1/borrow-lend
 * @query { name?, type? }
 */
router.get("/", getBorrowLendRecordsController);
/**
 * - Get All Person Balances API
 * - GET /api/v1/borrow-lend/balances
 */
router.get("/balances", getAllPersonBalancesController);
/**
 * - Get Single Person Balance & Records API
 * - GET /api/v1/borrow-lend/balances/:name
 */
router.get("/balances/:name", getPersonBalanceController);
/**
 * - Settle Borrow/Lend Balance with a Person API
 * - POST /api/v1/borrow-lend/settle
 * @body { name, accountId, paymentMethod, details? }
 */
router.post("/settle", settleBorrowLendController);
/**
 * - Free / Waive Owed Lending Balance (< ₹40) Without Account Credit API
 * - POST /api/v1/borrow-lend/free
 * @body { name, details? }
 */
router.post("/free", freeBorrowLendController);
/**
 * - Delete a BORROW Record Entered By Mistake API
 * - DELETE /api/v1/borrow-lend/:recordId
 * - LEND entries are removed by deleting their transaction; settlements are never deletable
 */
router.delete("/:recordId", deleteBorrowLendRecordController);
export default router;
