import express from "express";
import {
    createTransactionController,
    deleteTransactionController,
    exportTransactionsController,
    getMonthlyHistoryController,
    getSpendingSummaryController,
    getTransactionByIdController,
    getTransactionsController,
    transferController,
    updateTransactionController
} from "../controllers/transaction.controllers.js";
import { authMiddleware } from "../middlewares/auth.middlewares.js";
const router = express.Router();
router.use(authMiddleware);
/**
 * - Create Transaction API
 * - POST /api/v1/transactions
 * @body { accountId, amount, category, paymentMethod, details?, type? }
 */
router.post("/", createTransactionController);
/**
 * - Self Transfer / Cash Withdrawal API
 * - POST /api/v1/transactions/transfer
 * @body { fromAccountId, toAccountId, amount, paymentMethod, category?, details? }
 */
router.post("/transfer", transferController);
/**
 * - Get Spending, Income, Savings & Category Summary API
 * - GET /api/v1/transactions/summary
 * @query { accountId?, month?, startDate?, endDate? }
 */
router.get("/summary", getSpendingSummaryController);
/**
 * - Get Monthly History & Detailed Reports API (IST Month-wise)
 * - GET /api/v1/transactions/monthly-history
 * @query { accountId?, months? }
 */
router.get("/monthly-history", getMonthlyHistoryController);
/**
 * - Export Transactions as CSV API (same filters as the list, no pagination)
 * - GET /api/v1/transactions/export
 * @query { accountId?, category?, paymentMethod?, month?, startDate?, endDate?, q?, minAmount?, maxAmount? }
 * - NOTE: must be registered before "/:transactionId"
 */
router.get("/export", exportTransactionsController);
/**
 * - Get All Transactions API
 * - GET /api/v1/transactions
 * @query { accountId?, category?, paymentMethod?, month?, startDate?, endDate?, q?, minAmount?, maxAmount?, page?, limit? }
 *   (startDate / endDate accept YYYY-MM-DD, interpreted as whole IST days, or a full ISO timestamp)
 */
router.get("/", getTransactionsController);
/**
 * - Get Single Transaction API
 * - GET /api/v1/transactions/:transactionId
 */
router.get("/:transactionId", getTransactionByIdController);
/**
 * - Edit Transaction Note / Category API (amount & account are immutable ledger facts)
 * - PATCH /api/v1/transactions/:transactionId
 * @body { details?, category? }
 */
router.patch("/:transactionId", updateTransactionController);
/**
 * - Delete Transaction & Matching Ledger API
 * - DELETE /api/v1/transactions/:transactionId
 */
router.delete("/:transactionId", deleteTransactionController);
export default router;
