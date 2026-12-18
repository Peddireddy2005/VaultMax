import {
    deleteBudgetService,
    getBudgetsService,
    setBudgetService
} from "../services/budget.services.js";
/**
 * - PUT /api/v1/budgets
 * @body { category, amount }
 * - SET BUDGET CONTROLLER (create or update the monthly limit for a category)
 */
const setBudgetController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.category || data.amount === undefined) {
        return res.status(400).json({
            success: false,
            message: "category and amount are required!"
        });
    }
    const result = await setBudgetService(req.user.id, data.category, Number(data.amount));
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.budget && { budget: result.budget })
    });
};
/**
 * - GET /api/v1/budgets
 * @query { month? }
 * - GET BUDGETS WITH PROGRESS CONTROLLER
 */
const getBudgetsController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getBudgetsService(
        req.user.id,
        req.query.month ? String(req.query.month) : undefined
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.month && { month: result.month }),
        ...(result.monthLabel && { monthLabel: result.monthLabel }),
        ...(result.budgets && { budgets: result.budgets })
    });
};
/**
 * - DELETE /api/v1/budgets/:budgetId
 * - DELETE BUDGET CONTROLLER
 */
const deleteBudgetController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const budgetId = String(req.params.budgetId || "");
    if (!budgetId) {
        return res.status(400).json({
            success: false,
            message: "Budget Id is required!"
        });
    }
    const result = await deleteBudgetService(req.user.id, budgetId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.deletedBudgetId && { deletedBudgetId: result.deletedBudgetId })
    });
};
export { setBudgetController, getBudgetsController, deleteBudgetController };
