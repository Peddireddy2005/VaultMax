import express from "express";
import {
    deleteBudgetController,
    getBudgetsController,
    setBudgetController
} from "../controllers/budget.controllers.js";
import { authMiddleware } from "../middlewares/auth.middlewares.js";
const router = express.Router();
router.use(authMiddleware);
/**
 * - Set (Create / Update) a Monthly Budget API
 * - PUT /api/v1/budgets
 * @body { category, amount }   category = "ALL" (overall) or a spending category
 */
router.put("/", setBudgetController);
/**
 * - Get Budgets With Spending Progress API
 * - GET /api/v1/budgets
 * @query { month? }  (YYYY-MM, IST; defaults to the current month)
 */
router.get("/", getBudgetsController);
/**
 * - Delete Budget API
 * - DELETE /api/v1/budgets/:budgetId
 */
router.delete("/:budgetId", deleteBudgetController);
export default router;
