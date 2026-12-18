import { randomUUID } from "node:crypto";
import Budget from "../models/budget.model.js";
import { formatISTMonthLabel, getISTMonthKey, getISTMonthRange } from "../utils/date.utils.js";
import {
    AMOUNT_ERROR_MESSAGE,
    BUDGET_CATEGORIES,
    isValidAmount,
    roundMoney
} from "../utils/finance.utils.js";
import { getSpendingSummaryService } from "./transaction.services.js";
// Turns "WARNING" on once this share of a budget is used
const WARNING_THRESHOLD_PERCENT = 80;
const getStatus = (spent, amount) => {
    if (spent > amount) return "EXCEEDED";
    if ((spent / amount) * 100 >= WARNING_THRESHOLD_PERCENT) return "WARNING";
    return "OK";
};
/**
 * - PUT /api/v1/budgets
 * @body { category, amount }
 * @returns { statusCode, success, message, budget }
 * - Create the monthly budget for a category ("ALL" = overall spending), or update its amount if it exists
 */
const setBudgetService = async (userId, category, amount) => {
    if (!isValidAmount(amount)) {
        return {
            statusCode: 400,
            success: false,
            message: AMOUNT_ERROR_MESSAGE
        };
    }
    if (category !== "ALL" && !BUDGET_CATEGORIES.includes(category)) {
        return {
            statusCode: 400,
            success: false,
            message:
                "Category must be ALL or a spending category (transfers, income and loans can't be budgeted)!"
        };
    }
    try {
        const budget = await Budget.findOneAndUpdate(
            { userId, category },
            { $set: { amount }, $setOnInsert: { id: "BUD-" + randomUUID() } },
            { upsert: true, returnDocument: "after", runValidators: true }
        );
        if (!budget) {
            return {
                statusCode: 500,
                success: false,
                message: "Internal Server Error!"
            };
        }
        return {
            statusCode: 200,
            success: true,
            message: "Budget Saved Successfully!",
            budget: {
                id: budget.id,
                category: budget.category,
                amount: budget.amount
            }
        };
    } catch (err) {
        console.log(`Set Budget Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/budgets
 * @query { month? }  (YYYY-MM in IST, defaults to the current month)
 * @returns { statusCode, success, message, month, monthLabel, budgets }
 * - Every budget with that month's spending, remaining amount, percent used and status
 * - Spending comes from the same summary that powers "Money Pulse", so the numbers always agree
 */
const getBudgetsService = async (userId, month) => {
    const resolvedMonth = month && month.trim() ? month.trim() : getISTMonthKey();
    if (!getISTMonthRange(resolvedMonth)) {
        return {
            statusCode: 400,
            success: false,
            message: "Invalid month format! Use YYYY-MM (e.g. 2026-12)."
        };
    }
    try {
        const [budgets, summaryResult] = await Promise.all([
            Budget.find({ userId }),
            getSpendingSummaryService(userId, { month: resolvedMonth })
        ]);
        if (!summaryResult.success || !summaryResult.summary) {
            return {
                statusCode: summaryResult.statusCode,
                success: false,
                message: summaryResult.message
            };
        }
        const summary = summaryResult.summary;
        const categorySpend = new Map(
            summary.categoryWiseSpendings.map((c) => [c.category, c.totalAmount])
        );
        const progress = budgets.map((budget) => {
            const spent = roundMoney(
                budget.category === "ALL"
                    ? summary.totalSpendings
                    : categorySpend.get(budget.category) || 0
            );
            return {
                id: budget.id,
                category: budget.category,
                amount: budget.amount,
                spent,
                remaining: roundMoney(budget.amount - spent),
                percentUsed: Math.round((spent / budget.amount) * 1000) / 10,
                status: getStatus(spent, budget.amount)
            };
        });
        // Overall budget first, then the rest by how much of the limit is used
        progress.sort((a, b) => {
            if (a.category === "ALL") return -1;
            if (b.category === "ALL") return 1;
            return b.percentUsed - a.percentUsed;
        });
        return {
            statusCode: 200,
            success: true,
            message: "Budgets Fetched Successfully!",
            month: resolvedMonth,
            monthLabel: formatISTMonthLabel(resolvedMonth),
            budgets: progress
        };
    } catch (err) {
        console.log(`Get Budgets Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - DELETE /api/v1/budgets/:budgetId
 * @returns { statusCode, success, message, deletedBudgetId }
 */
const deleteBudgetService = async (userId, budgetId) => {
    try {
        const result = await Budget.deleteOne({ id: budgetId, userId });
        if (result.deletedCount === 0) {
            return {
                statusCode: 404,
                success: false,
                message: "Budget not Found!"
            };
        }
        return {
            statusCode: 200,
            success: true,
            message: "Budget Deleted Successfully!",
            deletedBudgetId: budgetId
        };
    } catch (err) {
        console.log(`Delete Budget Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
export { setBudgetService, getBudgetsService, deleteBudgetService };
