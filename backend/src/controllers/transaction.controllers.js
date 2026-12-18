import {
    createTransactionService,
    deleteTransactionService,
    exportTransactionsService,
    getMonthlyHistoryService,
    getSpendingSummaryService,
    getTransactionByIdService,
    getTransactionsService,
    transferService,
    updateTransactionService
} from "../services/transaction.services.js";
/**
 * - POST /api/v1/transactions
 * @body { accountId, amount, category, paymentMethod, details?, type? }
 * - CREATE TRANSACTION CONTROLLER
 * - Validate Request & Authenticated User
 * - Create Transaction and Ledger atomically via createTransactionService
 * - Send Response
 */
/**
 * Reads the shared list/export filters from the query string.
 * Numeric filters are only converted here; the service rejects NaN with a 400.
 */
const readTransactionFilters = (req) => ({
    accountId: req.query.accountId ? String(req.query.accountId) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
    paymentMethod: req.query.paymentMethod ? String(req.query.paymentMethod) : undefined,
    month: req.query.month ? String(req.query.month) : undefined,
    startDate: req.query.startDate ? String(req.query.startDate) : undefined,
    endDate: req.query.endDate ? String(req.query.endDate) : undefined,
    q: req.query.q ? String(req.query.q) : undefined,
    minAmount: req.query.minAmount ? Number(req.query.minAmount) : undefined,
    maxAmount: req.query.maxAmount ? Number(req.query.maxAmount) : undefined
});
const createTransactionController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.accountId || data.amount === undefined || !data.category || !data.paymentMethod) {
        return res.status(400).json({
            success: false,
            message: "accountId, amount, category, and paymentMethod are required!"
        });
    }
    const result = await createTransactionService(
        req.user.id,
        data.accountId,
        Number(data.amount),
        data.category,
        data.paymentMethod,
        data.details,
        data.type
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.transaction && { transaction: result.transaction }),
        ...(result.ledgerId && { ledgerId: result.ledgerId }),
        ...(result.updatedBalance !== undefined && { updatedBalance: result.updatedBalance })
    });
};
/**
 * - POST /api/v1/transactions/transfer
 * @body { fromAccountId, toAccountId, amount, paymentMethod, category?, details? }
 * - SELF TRANSFER / CASH WITHDRAWAL CONTROLLER
 * - Validate Request & Authenticated User
 * - Transfer balance between user's accounts via transferService
 * - Send Response
 */
const transferController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (
        !data.fromAccountId ||
        !data.toAccountId ||
        data.amount === undefined ||
        !data.paymentMethod
    ) {
        return res.status(400).json({
            success: false,
            message: "fromAccountId, toAccountId, amount, and paymentMethod are required!"
        });
    }
    const result = await transferService(
        req.user.id,
        data.fromAccountId,
        data.toAccountId,
        Number(data.amount),
        data.paymentMethod,
        data.category,
        data.details
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.fromAccount && { fromAccount: result.fromAccount }),
        ...(result.toAccount && { toAccount: result.toAccount }),
        ...(result.transactions && { transactions: result.transactions })
    });
};
/**
 * - GET /api/v1/transactions
 * @query { accountId?, category?, paymentMethod?, month?, startDate?, endDate?, page?, limit? }
 * - GET TRANSACTIONS CONTROLLER
 * - Validate Authenticated User
 * - Fetch filtered & paginated transactions via getTransactionsService
 * - Send Response
 */
const getTransactionsController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getTransactionsService(req.user.id, {
        ...readTransactionFilters(req),
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined
    });
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.transactions && { transactions: result.transactions }),
        ...(result.totalCount !== undefined && { totalCount: result.totalCount }),
        ...(result.page !== undefined && { page: result.page }),
        ...(result.limit !== undefined && { limit: result.limit })
    });
};
/**
 * - GET /api/v1/transactions/summary
 * @query { accountId?, month?, startDate?, endDate? }
 * - SPENDING & SAVINGS SUMMARY CONTROLLER
 * - Validate Authenticated User
 * - Aggregate spendings, income, savings, credit, debit, and category breakdown
 * - Send Response
 */
const getSpendingSummaryController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getSpendingSummaryService(req.user.id, {
        accountId: req.query.accountId ? String(req.query.accountId) : undefined,
        month: req.query.month ? String(req.query.month) : undefined,
        startDate: req.query.startDate ? String(req.query.startDate) : undefined,
        endDate: req.query.endDate ? String(req.query.endDate) : undefined
    });
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.summary && { summary: result.summary })
    });
};
/**
 * - GET /api/v1/transactions/monthly-history
 * @query { accountId?, months? }
 * - MONTHLY HISTORY & REPORTS CONTROLLER
 * - Validate Authenticated User
 * - Fetch per-month IST reports (spendings, savings, credit, debit, categories, payment methods)
 * - Send Response
 */
const getMonthlyHistoryController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getMonthlyHistoryService(req.user.id, {
        accountId: req.query.accountId ? String(req.query.accountId) : undefined,
        months: req.query.months ? Number(req.query.months) : undefined
    });
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.currentMonth && { currentMonth: result.currentMonth }),
        ...(result.months && { months: result.months })
    });
};
/**
 * - GET /api/v1/transactions/:transactionId
 * - GET SINGLE TRANSACTION CONTROLLER
 * - Validate Authenticated User & transactionId
 * - Fetch transaction via getTransactionByIdService
 * - Send Response
 */
const getTransactionByIdController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const transactionId = String(req.params.transactionId || "");
    if (!transactionId) {
        return res.status(400).json({
            success: false,
            message: "Transaction Id is required!"
        });
    }
    const result = await getTransactionByIdService(req.user.id, transactionId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.transaction && { transaction: result.transaction })
    });
};
/**
 * - DELETE /api/v1/transactions/:transactionId
 * - DELETE TRANSACTION & MATCHING LEDGER CONTROLLER
 * - Validate Authenticated User & transactionId
 * - Remove Transaction, Ledger (and paired transfer / un-settled LEND record) atomically via deleteTransactionService
 * - Send Response
 */
const deleteTransactionController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const transactionId = String(req.params.transactionId || "");
    if (!transactionId) {
        return res.status(400).json({
            success: false,
            message: "Transaction Id is required!"
        });
    }
    const result = await deleteTransactionService(req.user.id, transactionId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.deletedTransactionId && { deletedTransactionId: result.deletedTransactionId }),
        ...(result.deletedTransactionIds && {
            deletedTransactionIds: result.deletedTransactionIds
        }),
        ...(result.updatedBalance !== undefined && { updatedBalance: result.updatedBalance })
    });
};
/**
 * - GET /api/v1/transactions/export
 * @query { accountId?, category?, paymentMethod?, month?, startDate?, endDate?, q?, minAmount?, maxAmount? }
 * - EXPORT TRANSACTIONS CONTROLLER (streams a CSV file download)
 */
const exportTransactionsController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await exportTransactionsService(req.user.id, readTransactionFilters(req));
    if (!result.success || result.csv === undefined) {
        return res.status(result.statusCode).json({
            success: false,
            message: result.message
        });
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${result.filename}"`);
    res.setHeader("X-Row-Count", String(result.rowCount ?? 0));
    res.setHeader("Access-Control-Expose-Headers", "Content-Disposition, X-Row-Count");
    return res.status(200).send(result.csv);
};
/**
 * - PATCH /api/v1/transactions/:transactionId
 * @body { details?, category? }
 * - UPDATE TRANSACTION CONTROLLER
 */
const updateTransactionController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const transactionId = String(req.params.transactionId || "");
    if (!transactionId) {
        return res.status(400).json({
            success: false,
            message: "Transaction Id is required!"
        });
    }
    const data = req.body || {};
    const result = await updateTransactionService(req.user.id, transactionId, {
        details: data.details,
        category: data.category
    });
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.transaction && { transaction: result.transaction })
    });
};
export {
    exportTransactionsController,
    updateTransactionController,
    createTransactionController,
    transferController,
    getTransactionsController,
    getSpendingSummaryController,
    getMonthlyHistoryController,
    getTransactionByIdController,
    deleteTransactionController
};
