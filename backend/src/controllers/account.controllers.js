import {
    addFundsService,
    createAccountService,
    deleteAccountService,
    getAccountByIdService,
    getAccountsService,
    updateAccountService
} from "../services/account.services.js";
/**
 * - POST /api/v1/accounts
 * @body { source, name, initialBalance? }
 * - CREATE ACCOUNT CONTROLLER
 * - Validate Request & Authenticated User
 * - Send data to createAccountService
 * - Send Response
 */
const createAccountController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const data = req.body || {};
    if (!data.source || !data.name) {
        return res.status(400).json({
            success: false,
            message: "Source and Name are required!"
        });
    }
    const result = await createAccountService(
        req.user.id,
        data.source,
        data.name,
        data.initialBalance ?? 0
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.account && { account: result.account })
    });
};
/**
 * - GET /api/v1/accounts
 * - GET ALL USER ACCOUNTS CONTROLLER
 * - Validate Authenticated User
 * - Fetch all accounts & balances via getAccountsService
 * - Send Response
 */
const getAccountsController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getAccountsService(req.user.id);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.accounts && { accounts: result.accounts }),
        ...(result.totalBalance !== undefined && { totalBalance: result.totalBalance })
    });
};
/**
 * - GET /api/v1/accounts/:accountId
 * - GET SINGLE ACCOUNT CONTROLLER
 * - Validate Authenticated User & accountId
 * - Fetch account & balance via getAccountByIdService
 * - Send Response
 */
const getAccountByIdController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const accountId = String(req.params.accountId || "");
    if (!accountId) {
        return res.status(400).json({
            success: false,
            message: "Account Id is required!"
        });
    }
    const result = await getAccountByIdService(req.user.id, accountId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.account && { account: result.account })
    });
};
/**
 * - POST /api/v1/accounts/:accountId/add-funds
 * @body { amount, details?, category?, paymentMethod? }
 * - ADD FUNDS TO ACCOUNT CONTROLLER
 * - Validate Request & Authenticated User
 * - Credit amount to account via addFundsService
 * - Send Response
 */
const addFundsController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const accountId = String(req.params.accountId || "");
    const data = req.body || {};
    if (!accountId || data.amount === undefined) {
        return res.status(400).json({
            success: false,
            message: "Account Id and Amount are required!"
        });
    }
    const result = await addFundsService(
        req.user.id,
        accountId,
        Number(data.amount),
        data.details,
        data.category,
        data.paymentMethod
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.account && { account: result.account }),
        ...(result.transactionId && { transactionId: result.transactionId }),
        ...(result.ledgerId && { ledgerId: result.ledgerId })
    });
};
/**
 * - PATCH /api/v1/accounts/:accountId
 * @body { name }
 * - UPDATE ACCOUNT CONTROLLER
 * - Validate Request & Authenticated User
 * - Rename account via updateAccountService
 * - Send Response
 */
const updateAccountController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const accountId = String(req.params.accountId || "");
    const data = req.body || {};
    if (!accountId || !data.name) {
        return res.status(400).json({
            success: false,
            message: "Account Id and Name are required!"
        });
    }
    const result = await updateAccountService(req.user.id, accountId, data.name);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.account && { account: result.account })
    });
};
/**
 * - DELETE /api/v1/accounts/:accountId
 * - DELETE UNUSED ACCOUNT CONTROLLER
 */
const deleteAccountController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const accountId = String(req.params.accountId || "");
    if (!accountId) {
        return res.status(400).json({
            success: false,
            message: "Account Id is required!"
        });
    }
    const result = await deleteAccountService(req.user.id, accountId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.deletedAccountId && { deletedAccountId: result.deletedAccountId })
    });
};
export {
    deleteAccountController,
    createAccountController,
    getAccountsController,
    getAccountByIdController,
    addFundsController,
    updateAccountController
};
