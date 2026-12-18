import Account from "../models/account.model.js";
import Ledger from "../models/ledger.model.js";
import { roundMoney } from "../utils/finance.utils.js";
const computeLedgerTotals = async (matchQuery) => {
    const [totals] = await Ledger.aggregate([
        { $match: matchQuery },
        {
            $group: {
                _id: null,
                totalCredit: {
                    $sum: { $cond: [{ $eq: ["$type", "CREDIT"] }, "$amount", 0] }
                },
                totalDebit: {
                    $sum: { $cond: [{ $eq: ["$type", "DEBIT"] }, "$amount", 0] }
                },
                totalSelf: {
                    $sum: { $cond: [{ $eq: ["$type", "SELF"] }, "$amount", 0] }
                },
                totalInflow: {
                    $sum: {
                        $cond: [
                            {
                                $or: [
                                    { $eq: ["$type", "CREDIT"] },
                                    {
                                        $and: [
                                            { $eq: ["$type", "SELF"] },
                                            { $eq: ["$direction", "IN"] }
                                        ]
                                    }
                                ]
                            },
                            "$amount",
                            0
                        ]
                    }
                },
                totalOutflow: {
                    $sum: {
                        $cond: [
                            {
                                $or: [
                                    { $eq: ["$type", "DEBIT"] },
                                    {
                                        $and: [
                                            { $eq: ["$type", "SELF"] },
                                            { $eq: ["$direction", "OUT"] }
                                        ]
                                    }
                                ]
                            },
                            "$amount",
                            0
                        ]
                    }
                }
            }
        },
        {
            $project: {
                _id: 0,
                totalCredit: 1,
                totalDebit: 1,
                totalSelf: 1,
                netBalance: { $subtract: ["$totalInflow", "$totalOutflow"] }
            }
        }
    ]);
    if (!totals) {
        return { totalCredit: 0, totalDebit: 0, totalSelf: 0, netBalance: 0 };
    }
    return {
        totalCredit: roundMoney(totals.totalCredit),
        totalDebit: roundMoney(totals.totalDebit),
        totalSelf: roundMoney(totals.totalSelf),
        netBalance: roundMoney(totals.netBalance)
    };
};
/**
 * - GET /api/v1/ledgers
 * @query { accountId?, type?, page?, limit? }
 * @returns { statusCode, success, message, ledgers, totals, totalCount, page, limit }
 * - Resolve user's owned account IDs
 * - Filter immutable Ledger entries and compute totals
 * - Send Response
 */
const getLedgersService = async (userId, filters) => {
    try {
        if (
            filters.type &&
            filters.type !== "CREDIT" &&
            filters.type !== "DEBIT" &&
            filters.type !== "SELF"
        ) {
            return {
                statusCode: 400,
                success: false,
                message: "Ledger type should be CREDIT, DEBIT, or SELF!"
            };
        }
        const userAccounts = await Account.find({ userId }).select({ id: 1 });
        const ownedAccountIds = userAccounts.map((acc) => acc.id);
        if (filters.accountId && !ownedAccountIds.includes(filters.accountId)) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        if (ownedAccountIds.length === 0) {
            return {
                statusCode: 200,
                success: true,
                message: "Ledgers Fetched Successfully!",
                ledgers: [],
                totals: { totalCredit: 0, totalDebit: 0, totalSelf: 0, netBalance: 0 },
                totalCount: 0,
                page: 1,
                limit: 20
            };
        }
        const query = {
            accountId: filters.accountId ? filters.accountId : { $in: ownedAccountIds }
        };
        if (filters.type) {
            query.type = filters.type;
        }
        const page = Math.max(1, filters.page || 1);
        const limit = Math.min(100, Math.max(1, filters.limit || 20));
        const skip = (page - 1) * limit;
        const [ledgers, totalCount, totals] = await Promise.all([
            Ledger.find(query).sort({ _id: -1 }).skip(skip).limit(limit),
            Ledger.countDocuments(query),
            computeLedgerTotals(query)
        ]);
        return {
            statusCode: 200,
            success: true,
            message: "Ledgers Fetched Successfully!",
            ledgers,
            totals,
            totalCount,
            page,
            limit
        };
    } catch (err) {
        console.log(`Get Ledgers Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/ledgers/account/:accountId
 * @query { page?, limit? }
 * @returns { statusCode, success, message, ledgers, totals, totalCount, page, limit }
 * - Verify account ownership and delegate to getLedgersService
 */
const getAccountLedgersService = async (userId, accountId, page, limit) => {
    return getLedgersService(userId, { accountId, page, limit });
};
/**
 * - GET /api/v1/ledgers/:ledgerId
 * @returns { statusCode, success, message, ledger }
 * - Find ledger entry and verify its account belongs to userId
 * - Send Response
 */
const getLedgerByIdService = async (userId, ledgerId) => {
    try {
        const ledger = await Ledger.findOne({ id: ledgerId });
        if (!ledger) {
            return {
                statusCode: 404,
                success: false,
                message: "Ledger not Found!"
            };
        }
        const account = await Account.findOne({ id: ledger.accountId, userId });
        if (!account) {
            return {
                statusCode: 404,
                success: false,
                message: "Ledger not Found!"
            };
        }
        return {
            statusCode: 200,
            success: true,
            message: "Ledger Fetched Successfully!",
            ledger
        };
    } catch (err) {
        console.log(`Get Ledger By Id Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
export { getLedgersService, getAccountLedgersService, getLedgerByIdService };
