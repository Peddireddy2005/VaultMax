import {
    getAccountLedgersService,
    getLedgerByIdService,
    getLedgersService
} from "../services/ledger.services.js";
/**
 * - GET /api/v1/ledgers
 * @query { accountId?, type?, page?, limit? }
 * - GET LEDGERS CONTROLLER
 * - Validate Authenticated User
 * - Fetch immutable Ledger entries & totals via getLedgersService
 * - Send Response
 */
const getLedgersController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const result = await getLedgersService(req.user.id, {
        accountId: req.query.accountId ? String(req.query.accountId) : undefined,
        type: req.query.type ? String(req.query.type).toUpperCase() : undefined,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined
    });
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.ledgers && { ledgers: result.ledgers }),
        ...(result.totals && { totals: result.totals }),
        ...(result.totalCount !== undefined && { totalCount: result.totalCount }),
        ...(result.page !== undefined && { page: result.page }),
        ...(result.limit !== undefined && { limit: result.limit })
    });
};
/**
 * - GET /api/v1/ledgers/account/:accountId
 * @query { page?, limit? }
 * - GET ACCOUNT LEDGERS CONTROLLER
 * - Validate Authenticated User & accountId
 * - Fetch account ledger entries & totals via getAccountLedgersService
 * - Send Response
 */
const getAccountLedgersController = async (req, res) => {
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
    const result = await getAccountLedgersService(
        req.user.id,
        accountId,
        req.query.page ? Number(req.query.page) : undefined,
        req.query.limit ? Number(req.query.limit) : undefined
    );
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.ledgers && { ledgers: result.ledgers }),
        ...(result.totals && { totals: result.totals }),
        ...(result.totalCount !== undefined && { totalCount: result.totalCount }),
        ...(result.page !== undefined && { page: result.page }),
        ...(result.limit !== undefined && { limit: result.limit })
    });
};
/**
 * - GET /api/v1/ledgers/:ledgerId
 * - GET SINGLE LEDGER CONTROLLER
 * - Validate Authenticated User & ledgerId
 * - Fetch ledger entry via getLedgerByIdService
 * - Send Response
 */
const getLedgerByIdController = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized access!"
        });
    }
    const ledgerId = String(req.params.ledgerId || "");
    if (!ledgerId) {
        return res.status(400).json({
            success: false,
            message: "Ledger Id is required!"
        });
    }
    const result = await getLedgerByIdService(req.user.id, ledgerId);
    return res.status(result.statusCode).json({
        success: result.success,
        message: result.message,
        ...(result.ledger && { ledger: result.ledger })
    });
};
export { getLedgersController, getAccountLedgersController, getLedgerByIdController };
