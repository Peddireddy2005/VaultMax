import {
    createBorrowLendService,
    deleteBorrowLendRecordService,
    freeBorrowLendService,
    getAllPersonBalancesService,
    getBorrowLendRecordsService,
    getPersonBalanceService,
    settleBorrowLendService
} from "../services/borrow-lend.services.js";
/**
 * - POST /api/v1/borrow-lend
 * @body { name, type, amount, details?, accountId?, paymentMethod? }
 * - CREATE BORROW/LEND ENTRY CONTROLLER
 * - Validate Request & Authenticated User
 * - Create LEND (with Transaction & DEBIT Ledger) or BORROW record via createBorrowLendService
 * - Send Response with updated personBalance
 */
const createBorrowLendController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.name || !data.type || data.amount === undefined) {
        return res.status(400).json({
            success: false,
            message: "name, type, and amount are required!"
        });
    }
    if (data.type === "LEND" && (!data.accountId || !data.paymentMethod)) {
        return res.status(400).json({
            success: false,
            message: "accountId and paymentMethod are required when lending money!"
        });
    }
    const result = await createBorrowLendService(
        req.user.id,
        data.name,
        data.type,
        Number(data.amount),
        data.details,
        data.accountId,
        data.paymentMethod
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.record && { record: result.record }),
        ...(result.personBalance && { personBalance: result.personBalance }),
        ...(result.transactionId && { transactionId: result.transactionId }),
        ...(result.ledgerId && { ledgerId: result.ledgerId }),
        ...(result.updatedAccountBalance !== undefined && {
            updatedAccountBalance: result.updatedAccountBalance
        })
    });
};
/**
 * - GET /api/v1/borrow-lend
 * @query { name?, type? }
 * - GET BORROW/LEND RECORDS CONTROLLER
 * - Validate Authenticated User
 * - Fetch BorrowLend history via getBorrowLendRecordsService
 * - Send Response
 */
const getBorrowLendRecordsController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getBorrowLendRecordsService(req.user.id, {
        name: req.query.name ? String(req.query.name) : undefined,
        type: req.query.type ? String(req.query.type).toUpperCase() : undefined
    });
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.records && { records: result.records })
    });
};
/**
 * - GET /api/v1/borrow-lend/balances
 * - GET ALL PERSON BALANCES CONTROLLER
 * - Validate Authenticated User
 * - Fetch all per-person balances & overall totals via getAllPersonBalancesService
 * - Send Response
 */
const getAllPersonBalancesController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getAllPersonBalancesService(req.user.id);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.balances && { balances: result.balances }),
        ...(result.overall && { overall: result.overall })
    });
};
/**
 * - GET /api/v1/borrow-lend/balances/:name
 * - GET SINGLE PERSON BALANCE CONTROLLER
 * - Validate Authenticated User & person name
 * - Fetch person's post-settlement balance and history via getPersonBalanceService
 * - Send Response
 */
const getPersonBalanceController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const name = String(req.params.name || "");
    if (!name.trim()) {
        return res.status(400).json({
            success: false,
            message: "Person name is required!"
        });
    }
    const result = await getPersonBalanceService(req.user.id, name);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.name && { name: result.name }),
        ...(result.balance && { balance: result.balance }),
        ...(result.records && { records: result.records }),
        ...(result.activeRecords && { activeRecords: result.activeRecords })
    });
};
/**
 * - POST /api/v1/borrow-lend/settle
 * @body { name, accountId, paymentMethod, details? }
 * - SETTLE BORROW/LEND BALANCE CONTROLLER
 * - Validate Request & Authenticated User
 * - Settle balance atomically via settleBorrowLendService
 * - Send Response
 */
const settleBorrowLendController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.name || !data.accountId || !data.paymentMethod) {
        return res.status(400).json({
            success: false,
            message: "name, accountId, and paymentMethod are required!"
        });
    }
    const hasAmount =
        data.amount !== undefined && data.amount !== null && String(data.amount).trim() !== "";
    const parsedAmount = hasAmount ? Number(data.amount) : undefined;
    const result = await settleBorrowLendService(
        req.user.id,
        data.name,
        data.accountId,
        data.paymentMethod,
        data.details,
        parsedAmount
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.settled !== undefined && { settled: result.settled }),
        ...(result.settlementType && { settlementType: result.settlementType }),
        ...(result.settledAmount !== undefined && { settledAmount: result.settledAmount }),
        ...(result.personBalance && { personBalance: result.personBalance })
    });
};
/**
 * - POST /api/v1/borrow-lend/free
 * @body { name, details? }
 * - FREE / WAIVE BORROW-LEND BALANCE CONTROLLER
 * - Validate Request & Authenticated User
 * - Waive owed lending balance (< ₹40) without crediting any account via freeBorrowLendService
 * - Send Response
 */
const freeBorrowLendController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.name) {
        return res.status(400).json({
            success: false,
            message: "Person name is required!"
        });
    }
    const result = await freeBorrowLendService(req.user.id, data.name, data.details);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.waived !== undefined && { waived: result.waived }),
        ...(result.personBalance && { personBalance: result.personBalance })
    });
};
/**
 * - DELETE /api/v1/borrow-lend/:recordId
 * - DELETE BORROW ENTRY CONTROLLER (corrects a BORROW recorded by mistake)
 */
const deleteBorrowLendRecordController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const recordId = String(req.params.recordId || "");
    if (!recordId) {
        return res.status(400).json({
            success: false,
            message: "Record Id is required!"
        });
    }
    const result = await deleteBorrowLendRecordService(req.user.id, recordId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.deletedRecordId && { deletedRecordId: result.deletedRecordId }),
        ...(result.personBalance && { personBalance: result.personBalance })
    });
};
export {
    deleteBorrowLendRecordController,
    createBorrowLendController,
    getBorrowLendRecordsController,
    getAllPersonBalancesController,
    getPersonBalanceController,
    settleBorrowLendController,
    freeBorrowLendController
};
