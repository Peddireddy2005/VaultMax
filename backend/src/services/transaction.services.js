import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import Account from "../models/account.model.js";
import BorrowLend from "../models/borrow-lend.model.js";
import Ledger from "../models/ledger.model.js";
import Transaction from "../models/transaction.model.js";
import {
    CONFLICT_MESSAGE,
    isWriteConflict,
    lockAccountForUpdate
} from "../utils/account-lock.utils.js";
import { buildCsv } from "../utils/csv.utils.js";
import {
    IST_TIMEZONE,
    formatISTMonthLabel,
    formatTimeline,
    getISTMonthKey,
    getISTMonthRange,
    parseISTBoundary
} from "../utils/date.utils.js";
import {
    INCOME_CATEGORIES,
    INTERNAL_TRANSFER_CATEGORIES,
    LOAN_MANAGED_CATEGORIES,
    PAYMENT_METHODS,
    TRANSACTION_CATEGORIES,
    AMOUNT_ERROR_MESSAGE,
    isValidAmount,
    getAccountBalanceWithSession,
    isPaymentMethodValidForSource,
    roundMoney
} from "../utils/finance.utils.js";
/**
 * - POST /api/v1/transactions
 * @body { accountId, amount, category, paymentMethod, details?, type? }
 * @returns { statusCode, success, message, transaction, ledgerId, updatedBalance }
 * - Validate amount, category, paymentMethod, and account ownership
 * - Enforce paymentMethod <-> account source rules (CASH->CASH, UPI/CARD->BANK ACCOUNT)
 * - Verify sufficient balance for DEBIT transactions
 * - Create Transaction and Ledger atomically inside Mongoose session
 */
const createTransactionService = async (
    userId,
    accountId,
    amount,
    category,
    paymentMethod,
    details,
    type
) => {
    if (!isValidAmount(amount)) {
        return {
            statusCode: 400,
            success: false,
            message: AMOUNT_ERROR_MESSAGE
        };
    }
    if (!TRANSACTION_CATEGORIES.includes(category)) {
        return {
            statusCode: 400,
            success: false,
            message: "Invalid transaction category!"
        };
    }
    if (LOAN_MANAGED_CATEGORIES.includes(category)) {
        return {
            statusCode: 400,
            success: false,
            message: "LEND and SETTLEMENT entries are created from the Borrow/Lend section!"
        };
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return {
            statusCode: 400,
            success: false,
            message: "Payment method should be CASH, UPI, or CARD!"
        };
    }
    if (type && type !== "CREDIT" && type !== "DEBIT") {
        return {
            statusCode: 400,
            success: false,
            message: "Type should be either CREDIT or DEBIT!"
        };
    }
    const session = await mongoose.startSession();
    try {
        session.startTransaction({
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" }
        });
        const account = await Account.findOne({ id: accountId, userId }).session(session);
        if (!account) {
            await session.abortTransaction();
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        if (!isPaymentMethodValidForSource(paymentMethod, account.source)) {
            await session.abortTransaction();
            return {
                statusCode: 400,
                success: false,
                message:
                    paymentMethod === "CASH"
                        ? "CASH payment method can only be used with a CASH account!"
                        : "UPI and CARD payment methods can only be used with a BANK ACCOUNT!"
            };
        }
        const requestedFlow = type || (INCOME_CATEGORIES.includes(category) ? "CREDIT" : "DEBIT");
        const isSelfTransfer = INTERNAL_TRANSFER_CATEGORIES.includes(category);
        const ledgerType = isSelfTransfer ? "SELF" : requestedFlow;
        const ledgerDirection = requestedFlow === "CREDIT" ? "IN" : "OUT";
        if (ledgerDirection === "OUT") {
            await lockAccountForUpdate(account.id, session);
            const currentBalance = await getAccountBalanceWithSession(account.id, session);
            if (currentBalance < amount) {
                await session.abortTransaction();
                return {
                    statusCode: 400,
                    success: false,
                    message: "Insufficient balance in the selected account!"
                };
            }
        }
        const timeline = formatTimeline();
        const [transaction] = await Transaction.create(
            [
                {
                    id: "TRAN-" + randomUUID(),
                    accountId: account.id,
                    amount,
                    details: details?.trim() || "",
                    paymentMethod,
                    category,
                    timeline
                }
            ],
            { session }
        );
        const [ledger] = await Ledger.create(
            [
                {
                    id: "LDR-" + randomUUID(),
                    accountId: account.id,
                    transactionId: transaction.id,
                    type: ledgerType,
                    direction: ledgerDirection,
                    amount
                }
            ],
            { session }
        );
        const updatedBalance = await getAccountBalanceWithSession(account.id, session);
        await session.commitTransaction();
        return {
            statusCode: 201,
            success: true,
            message: "Transaction Created Successfully!",
            transaction: {
                id: transaction.id,
                accountId: transaction.accountId,
                amount: transaction.amount,
                details: transaction.details,
                paymentMethod: transaction.paymentMethod,
                category: transaction.category,
                timeline: transaction.timeline,
                ledgerType,
                ledgerDirection
            },
            ledgerId: ledger.id,
            updatedBalance
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        if (isWriteConflict(err)) {
            return { statusCode: 409, success: false, message: CONFLICT_MESSAGE };
        }
        console.log(`Create Transaction Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    } finally {
        await session.endSession();
    }
};
/**
 * - POST /api/v1/transactions/transfer
 * @body { fromAccountId, toAccountId, amount, paymentMethod, category?, details? }
 * @returns { statusCode, success, message, fromAccount, toAccount, transactions }
 * - Validate both accounts belong to user and are distinct
 * - Verify paymentMethod matches source account and sufficient balance exists
 * - Create DEBIT entry on source account and CREDIT entry on destination account atomically
 */
const transferService = async (
    userId,
    fromAccountId,
    toAccountId,
    amount,
    paymentMethod,
    category,
    details
) => {
    if (fromAccountId === toAccountId) {
        return {
            statusCode: 400,
            success: false,
            message: "Source and destination accounts must be different!"
        };
    }
    if (category !== undefined && !INTERNAL_TRANSFER_CATEGORIES.includes(category)) {
        return {
            statusCode: 400,
            success: false,
            message: "Transfer category should be SELF TRANSFER or CASH WITHDRAWAL!"
        };
    }
    if (!isValidAmount(amount)) {
        return {
            statusCode: 400,
            success: false,
            message: AMOUNT_ERROR_MESSAGE
        };
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return {
            statusCode: 400,
            success: false,
            message: "Payment method should be CASH, UPI, or CARD!"
        };
    }
    const session = await mongoose.startSession();
    try {
        session.startTransaction({
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" }
        });
        const fromAccount = await Account.findOne({ id: fromAccountId, userId }).session(session);
        const toAccount = await Account.findOne({ id: toAccountId, userId }).session(session);
        if (!fromAccount || !toAccount) {
            await session.abortTransaction();
            return {
                statusCode: 404,
                success: false,
                message: "Source or destination account not Found!"
            };
        }
        if (!isPaymentMethodValidForSource(paymentMethod, fromAccount.source)) {
            await session.abortTransaction();
            return {
                statusCode: 400,
                success: false,
                message:
                    paymentMethod === "CASH"
                        ? "CASH payment method can only be used from a CASH account!"
                        : "UPI and CARD payment methods can only be used from a BANK ACCOUNT!"
            };
        }
        await lockAccountForUpdate(fromAccount.id, session);
        const fromBalance = await getAccountBalanceWithSession(fromAccount.id, session);
        if (fromBalance < amount) {
            await session.abortTransaction();
            return {
                statusCode: 400,
                success: false,
                message: "Insufficient balance in source account!"
            };
        }
        const resolvedCategory =
            category ||
            (fromAccount.source === "BANK ACCOUNT" && toAccount.source === "CASH"
                ? "CASH WITHDRAWAL"
                : "SELF TRANSFER");
        const toPaymentMethod =
            toAccount.source === "CASH" ? "CASH" : paymentMethod === "CASH" ? "UPI" : paymentMethod;
        const timeline = formatTimeline();
        const transferDetails =
            details?.trim() || `Transfer from ${fromAccount.name} to ${toAccount.name}`;
        const [debitTransaction, creditTransaction] = await Transaction.create(
            [
                {
                    id: "TRAN-" + randomUUID(),
                    accountId: fromAccount.id,
                    amount,
                    details: transferDetails,
                    paymentMethod,
                    category: resolvedCategory,
                    timeline
                },
                {
                    id: "TRAN-" + randomUUID(),
                    accountId: toAccount.id,
                    amount,
                    details: transferDetails,
                    paymentMethod: toPaymentMethod,
                    category: resolvedCategory,
                    timeline
                }
            ],
            { session, ordered: true }
        );
        await Ledger.create(
            [
                {
                    id: "LDR-" + randomUUID(),
                    accountId: fromAccount.id,
                    transactionId: debitTransaction.id,
                    type: "SELF",
                    direction: "OUT",
                    amount
                },
                {
                    id: "LDR-" + randomUUID(),
                    accountId: toAccount.id,
                    transactionId: creditTransaction.id,
                    type: "SELF",
                    direction: "IN",
                    amount
                }
            ],
            { session, ordered: true }
        );
        const updatedFromBalance = await getAccountBalanceWithSession(fromAccount.id, session);
        const updatedToBalance = await getAccountBalanceWithSession(toAccount.id, session);
        await session.commitTransaction();
        return {
            statusCode: 201,
            success: true,
            message: "Transfer Completed Successfully!",
            fromAccount: {
                id: fromAccount.id,
                balance: updatedFromBalance
            },
            toAccount: {
                id: toAccount.id,
                balance: updatedToBalance
            },
            transactions: [
                {
                    id: debitTransaction.id,
                    accountId: debitTransaction.accountId,
                    amount: debitTransaction.amount,
                    details: debitTransaction.details,
                    paymentMethod: debitTransaction.paymentMethod,
                    category: debitTransaction.category,
                    timeline: debitTransaction.timeline,
                    ledgerType: "SELF",
                    ledgerDirection: "OUT"
                },
                {
                    id: creditTransaction.id,
                    accountId: creditTransaction.accountId,
                    amount: creditTransaction.amount,
                    details: creditTransaction.details,
                    paymentMethod: creditTransaction.paymentMethod,
                    category: creditTransaction.category,
                    timeline: creditTransaction.timeline,
                    ledgerType: "SELF",
                    ledgerDirection: "IN"
                }
            ]
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        if (isWriteConflict(err)) {
            return { statusCode: 409, success: false, message: CONFLICT_MESSAGE };
        }
        console.log(`Transfer Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    } finally {
        await session.endSession();
    }
};
const resolveDateRange = (filters) => {
    if (filters.month && filters.month !== "all") {
        const range = getISTMonthRange(filters.month);
        if (!range) {
            return { error: "Invalid month format! Use YYYY-MM (e.g. 2026-12)." };
        }
        return {
            dateFilter: { $gte: range.startDate, $lte: range.endDate },
            month: filters.month,
            monthLabel: formatISTMonthLabel(filters.month)
        };
    }
    if (filters.startDate || filters.endDate) {
        const dateFilter = {};
        if (filters.startDate) {
            const start = parseISTBoundary(filters.startDate, "start");
            if (!start) {
                return { error: "Invalid startDate format! Use YYYY-MM-DD or an ISO timestamp." };
            }
            dateFilter.$gte = start;
        }
        if (filters.endDate) {
            const end = parseISTBoundary(filters.endDate, "end");
            if (!end) {
                return { error: "Invalid endDate format! Use YYYY-MM-DD or an ISO timestamp." };
            }
            dateFilter.$lte = end;
        }
        return { dateFilter };
    }
    if (filters.month === "all") {
        return { month: "all", monthLabel: "All Time" };
    }
    return {};
};
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * - Shared filter builder for the list and the CSV export, so both always agree on what "filtered" means
 * - Returns either an error response or the Mongo query + the user's owned account ids
 */
const buildTransactionQuery = async (userId, filters) => {
    const userAccounts = await Account.find({ userId }).select({ id: 1 });
    const ownedAccountIds = userAccounts.map((acc) => acc.id);
    // No accounts -> nothing to match (not an error)
    if (ownedAccountIds.length === 0) {
        return { query: null, ownedAccountIds };
    }
    if (filters.accountId && !ownedAccountIds.includes(filters.accountId)) {
        return { error: { statusCode: 404, message: "Account not Found!" } };
    }
    const query = {
        accountId: filters.accountId ? filters.accountId : { $in: ownedAccountIds }
    };
    if (filters.category) {
        query.category = filters.category;
    }
    if (filters.paymentMethod) {
        query.paymentMethod = filters.paymentMethod;
    }
    const resolvedRange = resolveDateRange(filters);
    if (resolvedRange.error) {
        return { error: { statusCode: 400, message: resolvedRange.error } };
    }
    if (resolvedRange.dateFilter) {
        query.createdAt = resolvedRange.dateFilter;
    }
    const searchText = filters.q?.trim();
    if (searchText) {
        if (searchText.length > 100) {
            return {
                error: { statusCode: 400, message: "Search text must be at most 100 characters!" }
            };
        }
        query.details = { $regex: escapeRegex(searchText), $options: "i" };
    }
    const hasMin = filters.minAmount !== undefined;
    const hasMax = filters.maxAmount !== undefined;
    if (hasMin || hasMax) {
        if (
            (hasMin && (!Number.isFinite(filters.minAmount) || filters.minAmount < 0)) ||
            (hasMax && (!Number.isFinite(filters.maxAmount) || filters.maxAmount < 0))
        ) {
            return {
                error: {
                    statusCode: 400,
                    message: "minAmount and maxAmount must be valid non-negative numbers!"
                }
            };
        }
        if (hasMin && hasMax && filters.minAmount > filters.maxAmount) {
            return {
                error: { statusCode: 400, message: "minAmount cannot be greater than maxAmount!" }
            };
        }
        query.amount = {
            ...(hasMin && { $gte: filters.minAmount }),
            ...(hasMax && { $lte: filters.maxAmount })
        };
    }
    return { query, ownedAccountIds };
};
/**
 * - GET /api/v1/transactions
 * @query { accountId?, category?, paymentMethod?, month?, startDate?, endDate?, q?, minAmount?, maxAmount?, page?, limit? }
 * @returns { statusCode, success, message, transactions, totalCount, page, limit }
 * - Resolve user's owned account IDs
 * - Filter by criteria, IST month (YYYY-MM), date range (date-only values are whole IST days),
 *   details text search and amount range
 * - Attach ledgerType from Ledger and return paginated list
 */
const getTransactionsService = async (userId, filters) => {
    try {
        const built = await buildTransactionQuery(userId, filters);
        if ("error" in built) {
            return {
                statusCode: built.error.statusCode,
                success: false,
                message: built.error.message
            };
        }
        if (built.query === null) {
            return {
                statusCode: 200,
                success: true,
                message: "Transactions Fetched Successfully!",
                transactions: [],
                totalCount: 0,
                page: 1,
                limit: 20
            };
        }
        const query = built.query;
        const page = Math.max(1, filters.page || 1);
        const limit = Math.min(100, Math.max(1, filters.limit || 20));
        const skip = (page - 1) * limit;
        const [transactions, totalCount] = await Promise.all([
            Transaction.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
            Transaction.countDocuments(query)
        ]);
        const transactionIds = transactions.map((t) => t.id);
        const ledgers = await Ledger.find({
            transactionId: { $in: transactionIds }
        }).select({ transactionId: 1, type: 1, direction: 1 });
        const ledgerMap = new Map();
        for (const ledger of ledgers) {
            ledgerMap.set(ledger.transactionId, { type: ledger.type, direction: ledger.direction });
        }
        return {
            statusCode: 200,
            success: true,
            message: "Transactions Fetched Successfully!",
            transactions: transactions.map((t) => {
                const ledgerMeta = ledgerMap.get(t.id);
                return {
                    id: t.id,
                    accountId: t.accountId,
                    amount: t.amount,
                    details: t.details,
                    paymentMethod: t.paymentMethod,
                    category: t.category,
                    timeline: t.timeline,
                    ledgerType: ledgerMeta?.type,
                    ledgerDirection: ledgerMeta?.direction
                };
            }),
            totalCount,
            page,
            limit
        };
    } catch (err) {
        console.log(`Get Transactions Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
const EXPORT_MAX_ROWS = 50_000;
/**
 * - GET /api/v1/transactions/export
 * @query same filters as GET /transactions (without pagination)
 * @returns { statusCode, success, message, csv, filename }
 * - Exports every matching transaction (newest first, capped at 50,000 rows) as a CSV document
 */
const exportTransactionsService = async (userId, filters) => {
    try {
        const built = await buildTransactionQuery(userId, filters);
        if ("error" in built) {
            return {
                statusCode: built.error.statusCode,
                success: false,
                message: built.error.message
            };
        }
        const header = [
            "Date & Time (IST)",
            "Account",
            "Category",
            "Payment Method",
            "Type",
            "Direction",
            "Amount (INR)",
            "Details",
            "Transaction ID"
        ];
        let rows = [];
        if (built.query !== null) {
            const [transactions, accounts] = await Promise.all([
                Transaction.find(built.query)
                    .sort({ createdAt: -1, _id: -1 })
                    .limit(EXPORT_MAX_ROWS),
                Account.find({ userId }).select({ id: 1, name: 1 })
            ]);
            const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
            const ledgers = await Ledger.find({
                transactionId: { $in: transactions.map((t) => t.id) }
            }).select({ transactionId: 1, type: 1, direction: 1 });
            const ledgerMap = new Map(ledgers.map((l) => [l.transactionId, l]));
            rows = transactions.map((t) => {
                const ledger = ledgerMap.get(t.id);
                return [
                    t.timeline,
                    accountNames.get(t.accountId) || t.accountId,
                    t.category,
                    t.paymentMethod,
                    ledger?.type || "",
                    ledger?.direction || "",
                    t.amount,
                    t.details || "",
                    t.id
                ];
            });
        }
        const scope =
            filters.month && filters.month !== "all"
                ? filters.month
                : filters.startDate || filters.endDate
                  ? `${filters.startDate || "start"}_to_${filters.endDate || "now"}`
                  : "all-time";
        const safeScope = scope.replace(/[^0-9A-Za-z_-]/g, "");
        return {
            statusCode: 200,
            success: true,
            message: "Transactions Exported Successfully!",
            csv: buildCsv(header, rows),
            filename: `vaultmax-transactions-${safeScope}.csv`,
            rowCount: rows.length
        };
    } catch (err) {
        console.log(`Export Transactions Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/transactions/:transactionId
 * @returns { statusCode, success, message, transaction }
 * - Fetch single transaction and verify account ownership
 * - Attach ledgerType
 * - Send Response
 */
const getTransactionByIdService = async (userId, transactionId) => {
    try {
        const transaction = await Transaction.findOne({ id: transactionId });
        if (!transaction) {
            return {
                statusCode: 404,
                success: false,
                message: "Transaction not Found!"
            };
        }
        const account = await Account.findOne({ id: transaction.accountId, userId });
        if (!account) {
            return {
                statusCode: 404,
                success: false,
                message: "Transaction not Found!"
            };
        }
        const ledger = await Ledger.findOne({ transactionId: transaction.id }).select({
            type: 1,
            direction: 1
        });
        return {
            statusCode: 200,
            success: true,
            message: "Transaction Fetched Successfully!",
            transaction: {
                id: transaction.id,
                accountId: transaction.accountId,
                amount: transaction.amount,
                details: transaction.details,
                paymentMethod: transaction.paymentMethod,
                category: transaction.category,
                timeline: transaction.timeline,
                ledgerType: ledger?.type,
                ledgerDirection: ledger?.direction
            }
        };
    } catch (err) {
        console.log(`Get Transaction By Id Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - PATCH /api/v1/transactions/:transactionId
 * @body { details?, category? }
 * @returns { statusCode, success, message, transaction }
 * - Lets the user correct the note and/or category of a regular transaction
 * - Amount, account, payment method and direction are deliberately NOT editable: they are backed by the
 *   immutable ledger, so a mistake there is fixed by deleting the entry and recreating it
 * - Transfer legs and Borrow/Lend-managed entries (LEND / SETTLEMENT) cannot be edited, and a transaction
 *   cannot be re-categorised into those groups (that would break the books)
 */
const updateTransactionService = async (userId, transactionId, changes) => {
    try {
        if (changes.details === undefined && changes.category === undefined) {
            return {
                statusCode: 400,
                success: false,
                message: "Provide details and/or category to update!"
            };
        }
        if (changes.category !== undefined && !TRANSACTION_CATEGORIES.includes(changes.category)) {
            return {
                statusCode: 400,
                success: false,
                message: "Invalid transaction category!"
            };
        }
        const transaction = await Transaction.findOne({ id: transactionId });
        const account = transaction
            ? await Account.findOne({ id: transaction.accountId, userId })
            : null;
        if (!transaction || !account) {
            return {
                statusCode: 404,
                success: false,
                message: "Transaction not Found!"
            };
        }
        const ledger = await Ledger.findOne({ transactionId: transaction.id }).select({
            type: 1,
            direction: 1
        });
        if (
            LOAN_MANAGED_CATEGORIES.includes(transaction.category) ||
            INTERNAL_TRANSFER_CATEGORIES.includes(transaction.category) ||
            ledger?.type === "SELF"
        ) {
            return {
                statusCode: 400,
                success: false,
                message:
                    "Transfers, withdrawals and loan entries can't be edited. Delete and recreate them instead!"
            };
        }
        if (changes.category !== undefined) {
            if (
                LOAN_MANAGED_CATEGORIES.includes(changes.category) ||
                INTERNAL_TRANSFER_CATEGORIES.includes(changes.category)
            ) {
                return {
                    statusCode: 400,
                    success: false,
                    message: "A transaction can't be moved into a transfer or loan category!"
                };
            }
            if (ledger?.type === "DEBIT" && INCOME_CATEGORIES.includes(changes.category)) {
                return {
                    statusCode: 400,
                    success: false,
                    message: "An expense can't be re-categorised as income!"
                };
            }
            transaction.category = changes.category;
        }
        if (changes.details !== undefined) {
            transaction.details = changes.details.trim();
        }
        await transaction.save();
        return {
            statusCode: 200,
            success: true,
            message: "Transaction Updated Successfully!",
            transaction: {
                id: transaction.id,
                accountId: transaction.accountId,
                amount: transaction.amount,
                details: transaction.details,
                paymentMethod: transaction.paymentMethod,
                category: transaction.category,
                timeline: transaction.timeline,
                ledgerType: ledger?.type,
                ledgerDirection: ledger?.direction
            }
        };
    } catch (err) {
        console.log(`Update Transaction Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - DELETE /api/v1/transactions/:transactionId
 * @returns { statusCode, success, message, deletedTransactionId, deletedTransactionIds, updatedBalance }
 * - Verify transaction and account ownership
 * - Block direct deletion of SETTLEMENT transactions or settled LEND transactions
 * - Verify deleting inflow entries will not drive account balances negative
 * - Atomically remove Transaction(s), Ledger entry(s), and any un-settled LEND BorrowLend link
 */
const deleteTransactionService = async (userId, transactionId) => {
    if (!transactionId || !transactionId.trim()) {
        return {
            statusCode: 400,
            success: false,
            message: "Transaction Id is required!"
        };
    }
    const session = await mongoose.startSession();
    try {
        session.startTransaction({
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" }
        });
        const transaction = await Transaction.findOne({ id: transactionId }).session(session);
        if (!transaction) {
            await session.abortTransaction();
            return {
                statusCode: 404,
                success: false,
                message: "Transaction not Found!"
            };
        }
        const userAccounts = await Account.find({ userId }).select({ id: 1 }).session(session);
        const ownedAccountIds = userAccounts.map((acc) => acc.id);
        if (!ownedAccountIds.includes(transaction.accountId)) {
            await session.abortTransaction();
            return {
                statusCode: 404,
                success: false,
                message: "Transaction not Found!"
            };
        }
        if (transaction.category === "SETTLEMENT") {
            await session.abortTransaction();
            return {
                statusCode: 400,
                success: false,
                message:
                    "Settlement transactions are managed by Borrow/Lend and cannot be deleted directly!"
            };
        }
        const primaryLedger = await Ledger.findOne({
            transactionId: transaction.id,
            accountId: transaction.accountId
        }).session(session);
        const txnIdsToDelete = [transaction.id];
        const legsToDelete = primaryLedger ? [primaryLedger] : [];
        if (primaryLedger?.type === "SELF") {
            const candidateSiblingTxns = await Transaction.find({
                id: { $ne: transaction.id },
                accountId: { $in: ownedAccountIds },
                amount: transaction.amount,
                category: transaction.category,
                timeline: transaction.timeline,
                details: transaction.details
            }).session(session);
            if (candidateSiblingTxns.length > 0) {
                const oppositeDirection = primaryLedger.direction === "IN" ? "OUT" : "IN";
                const pairedLedger = await Ledger.findOne({
                    transactionId: { $in: candidateSiblingTxns.map((t) => t.id) },
                    type: "SELF",
                    direction: oppositeDirection,
                    amount: transaction.amount
                }).session(session);
                if (pairedLedger) {
                    txnIdsToDelete.push(pairedLedger.transactionId);
                    legsToDelete.push(pairedLedger);
                }
            }
        }
        const linkedBorrowLend = await BorrowLend.findOne({
            userId,
            transactionId: transaction.id
        }).session(session);
        if (linkedBorrowLend) {
            const settlementAfter = await BorrowLend.findOne({
                userId,
                name: linkedBorrowLend.name,
                type: { $in: ["SETTLED", "PARTIAL_SETTLED"] },
                $or: linkedBorrowLend.createdAt
                    ? [
                          { createdAt: { $gt: linkedBorrowLend.createdAt } },
                          {
                              createdAt: linkedBorrowLend.createdAt,
                              _id: { $gt: linkedBorrowLend._id }
                          }
                      ]
                    : [{ _id: { $gt: linkedBorrowLend._id } }]
            }).session(session);
            if (settlementAfter) {
                await session.abortTransaction();
                return {
                    statusCode: 400,
                    success: false,
                    message:
                        "Cannot delete this LEND transaction because a settlement has already been recorded for this person!"
                };
            }
        }
        for (const leg of legsToDelete) {
            if (leg.direction === "IN" || leg.type === "CREDIT") {
                await lockAccountForUpdate(leg.accountId, session);
                const currentBalance = await getAccountBalanceWithSession(leg.accountId, session);
                if (currentBalance - leg.amount < 0) {
                    await session.abortTransaction();
                    return {
                        statusCode: 400,
                        success: false,
                        message:
                            "Cannot delete this inflow transaction because deleting it would make the account balance negative!"
                    };
                }
            }
        }
        await Transaction.deleteMany({ id: { $in: txnIdsToDelete } }).session(session);
        await Ledger.deleteMany(
            { transactionId: { $in: txnIdsToDelete } },
            { allowTransactionDelete: true }
        ).session(session);
        if (linkedBorrowLend) {
            await BorrowLend.deleteOne({ id: linkedBorrowLend.id, userId }).session(session);
        }
        const updatedBalance = await getAccountBalanceWithSession(transaction.accountId, session);
        await session.commitTransaction();
        return {
            statusCode: 200,
            success: true,
            message: "Transaction & Ledger Deleted Successfully!",
            deletedTransactionId: transaction.id,
            deletedTransactionIds: txnIdsToDelete,
            updatedBalance
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        if (isWriteConflict(err)) {
            return { statusCode: 409, success: false, message: CONFLICT_MESSAGE };
        }
        console.log(`Delete Transaction Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    } finally {
        await session.endSession();
    }
};
/**
 * - GET /api/v1/transactions/summary
 * @query { accountId?, month?, startDate?, endDate? }
 * @returns { statusCode, success, message, summary }
 * - Defaults to the current IST month (YYYY-MM) unless month=all or startDate/endDate is provided
 * - Aggregate Credit, Debit, Spendings, Income, Savings, Category-wise & PaymentMethod-wise spendings
 * - Exclude internal transfer categories (SELF TRANSFER, CASH WITHDRAWAL) from spendings/income
 */
const getSpendingSummaryService = async (userId, filters) => {
    try {
        const userAccounts = await Account.find({ userId }).select({ id: 1 });
        const ownedAccountIds = userAccounts.map((acc) => acc.id);
        if (filters.accountId && !ownedAccountIds.includes(filters.accountId)) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        const effectiveFilters =
            !filters.month && !filters.startDate && !filters.endDate
                ? { ...filters, month: getISTMonthKey() }
                : filters;
        const resolvedRange = resolveDateRange(effectiveFilters);
        if (resolvedRange.error) {
            return {
                statusCode: 400,
                success: false,
                message: resolvedRange.error
            };
        }
        const targetAccountIds = filters.accountId ? [filters.accountId] : ownedAccountIds;
        if (targetAccountIds.length === 0) {
            return {
                statusCode: 200,
                success: true,
                message: "Spending Summary Fetched Successfully!",
                summary: {
                    ...(resolvedRange.month && { month: resolvedRange.month }),
                    ...(resolvedRange.monthLabel && { monthLabel: resolvedRange.monthLabel }),
                    totalCredit: 0,
                    totalDebit: 0,
                    totalSpendings: 0,
                    totalIncome: 0,
                    totalSavings: 0,
                    categoryWiseSpendings: [],
                    paymentMethodWiseSpendings: []
                }
            };
        }
        const transactionMatch = {};
        if (resolvedRange.dateFilter) {
            transactionMatch["transaction.createdAt"] = resolvedRange.dateFilter;
        }
        const basePipeline = [
            { $match: { accountId: { $in: targetAccountIds } } },
            {
                $lookup: {
                    from: "transactions",
                    localField: "transactionId",
                    foreignField: "id",
                    as: "transaction"
                }
            },
            { $unwind: "$transaction" },
            ...(Object.keys(transactionMatch).length > 0 ? [{ $match: transactionMatch }] : [])
        ];
        const [aggregated] = await Ledger.aggregate([
            ...basePipeline,
            {
                $facet: {
                    totals: [
                        {
                            $group: {
                                _id: null,
                                totalCredit: {
                                    $sum: { $cond: [{ $eq: ["$type", "CREDIT"] }, "$amount", 0] }
                                },
                                totalDebit: {
                                    $sum: { $cond: [{ $eq: ["$type", "DEBIT"] }, "$amount", 0] }
                                },
                                totalIncome: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $eq: ["$type", "CREDIT"] },
                                                    {
                                                        $not: [
                                                            {
                                                                $in: [
                                                                    "$transaction.category",
                                                                    INTERNAL_TRANSFER_CATEGORIES
                                                                ]
                                                            }
                                                        ]
                                                    }
                                                ]
                                            },
                                            "$amount",
                                            0
                                        ]
                                    }
                                },
                                totalSpendings: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $and: [
                                                    { $eq: ["$type", "DEBIT"] },
                                                    {
                                                        $not: [
                                                            {
                                                                $in: [
                                                                    "$transaction.category",
                                                                    INTERNAL_TRANSFER_CATEGORIES
                                                                ]
                                                            }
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
                        }
                    ],
                    categoryWiseSpendings: [
                        {
                            $match: {
                                type: "DEBIT",
                                "transaction.category": { $nin: INTERNAL_TRANSFER_CATEGORIES }
                            }
                        },
                        {
                            $group: {
                                _id: "$transaction.category",
                                totalAmount: { $sum: "$amount" },
                                count: { $sum: 1 }
                            }
                        },
                        {
                            $project: {
                                _id: 0,
                                category: "$_id",
                                totalAmount: 1,
                                count: 1
                            }
                        },
                        { $sort: { totalAmount: -1 } }
                    ],
                    paymentMethodWiseSpendings: [
                        {
                            $match: {
                                type: "DEBIT",
                                "transaction.category": { $nin: INTERNAL_TRANSFER_CATEGORIES }
                            }
                        },
                        {
                            $group: {
                                _id: "$transaction.paymentMethod",
                                totalAmount: { $sum: "$amount" },
                                count: { $sum: 1 }
                            }
                        },
                        {
                            $project: {
                                _id: 0,
                                paymentMethod: "$_id",
                                totalAmount: 1,
                                count: 1
                            }
                        },
                        { $sort: { totalAmount: -1 } }
                    ]
                }
            }
        ]);
        const totals = aggregated?.totals[0] || {
            totalCredit: 0,
            totalDebit: 0,
            totalIncome: 0,
            totalSpendings: 0
        };
        return {
            statusCode: 200,
            success: true,
            message: "Spending Summary Fetched Successfully!",
            summary: {
                ...(resolvedRange.month && { month: resolvedRange.month }),
                ...(resolvedRange.monthLabel && { monthLabel: resolvedRange.monthLabel }),
                totalCredit: roundMoney(totals.totalCredit),
                totalDebit: roundMoney(totals.totalDebit),
                totalSpendings: roundMoney(totals.totalSpendings),
                totalIncome: roundMoney(totals.totalIncome),
                totalSavings: roundMoney(totals.totalIncome - totals.totalSpendings),
                categoryWiseSpendings: (aggregated?.categoryWiseSpendings || []).map((c) => ({
                    ...c,
                    totalAmount: roundMoney(c.totalAmount)
                })),
                paymentMethodWiseSpendings: (aggregated?.paymentMethodWiseSpendings || []).map(
                    (m) => ({
                        ...m,
                        totalAmount: roundMoney(m.totalAmount)
                    })
                )
            }
        };
    } catch (err) {
        console.log(`Get Spending Summary Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/transactions/monthly-history
 * @query { accountId?, months? }
 * @returns { statusCode, success, message, currentMonth, months }
 * - Groups user's transactions by IST calendar month (Asia/Kolkata, YYYY-MM)
 * - Always includes current IST month and returns per-month Spendings, Savings, Credit, Debit,
 *   Category-wise breakdown, and PaymentMethod-wise breakdown sorted newest first
 */
const getMonthlyHistoryService = async (userId, filters) => {
    try {
        const currentMonth = getISTMonthKey();
        const userAccounts = await Account.find({ userId }).select({ id: 1 });
        const ownedAccountIds = userAccounts.map((acc) => acc.id);
        if (filters.accountId && !ownedAccountIds.includes(filters.accountId)) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        const targetAccountIds = filters.accountId ? [filters.accountId] : ownedAccountIds;
        const createEmptyBucket = (monthKey) => ({
            month: monthKey,
            label: formatISTMonthLabel(monthKey),
            totalCredit: 0,
            totalDebit: 0,
            totalIncome: 0,
            totalSpendings: 0,
            transactionCount: 0,
            categories: new Map(),
            methods: new Map()
        });
        const monthMap = new Map();
        monthMap.set(currentMonth, createEmptyBucket(currentMonth));
        if (targetAccountIds.length > 0) {
            const rows = await Ledger.aggregate([
                { $match: { accountId: { $in: targetAccountIds } } },
                {
                    $lookup: {
                        from: "transactions",
                        localField: "transactionId",
                        foreignField: "id",
                        as: "transaction"
                    }
                },
                { $unwind: "$transaction" },
                {
                    $group: {
                        _id: {
                            month: {
                                $dateToString: {
                                    format: "%Y-%m",
                                    date: "$transaction.createdAt",
                                    timezone: IST_TIMEZONE
                                }
                            },
                            type: "$type",
                            category: "$transaction.category",
                            paymentMethod: "$transaction.paymentMethod"
                        },
                        totalAmount: { $sum: "$amount" },
                        count: { $sum: 1 }
                    }
                }
            ]);
            for (const row of rows) {
                const { month, type, category, paymentMethod } = row._id;
                if (!month) continue;
                let bucket = monthMap.get(month);
                if (!bucket) {
                    bucket = createEmptyBucket(month);
                    monthMap.set(month, bucket);
                }
                bucket.transactionCount += row.count;
                const isInternalTransfer = INTERNAL_TRANSFER_CATEGORIES.includes(category);
                if (type === "CREDIT") {
                    bucket.totalCredit += row.totalAmount;
                    if (!isInternalTransfer) {
                        bucket.totalIncome += row.totalAmount;
                    }
                } else if (type === "DEBIT") {
                    bucket.totalDebit += row.totalAmount;
                    if (!isInternalTransfer) {
                        bucket.totalSpendings += row.totalAmount;
                        const prevCat = bucket.categories.get(category) || {
                            totalAmount: 0,
                            count: 0
                        };
                        bucket.categories.set(category, {
                            totalAmount: prevCat.totalAmount + row.totalAmount,
                            count: prevCat.count + row.count
                        });
                        const prevMethod = bucket.methods.get(paymentMethod) || {
                            totalAmount: 0,
                            count: 0
                        };
                        bucket.methods.set(paymentMethod, {
                            totalAmount: prevMethod.totalAmount + row.totalAmount,
                            count: prevMethod.count + row.count
                        });
                    }
                }
            }
        }
        let months = Array.from(monthMap.values())
            .sort((a, b) => b.month.localeCompare(a.month))
            .map((bucket) => {
                const categoryWiseSpendings = Array.from(bucket.categories.entries())
                    .map(([category, stats]) => ({
                        category,
                        totalAmount: roundMoney(stats.totalAmount),
                        count: stats.count
                    }))
                    .sort((a, b) => b.totalAmount - a.totalAmount);
                const paymentMethodWiseSpendings = Array.from(bucket.methods.entries())
                    .map(([paymentMethod, stats]) => ({
                        paymentMethod,
                        totalAmount: roundMoney(stats.totalAmount),
                        count: stats.count
                    }))
                    .sort((a, b) => b.totalAmount - a.totalAmount);
                return {
                    month: bucket.month,
                    label: bucket.label,
                    totalCredit: roundMoney(bucket.totalCredit),
                    totalDebit: roundMoney(bucket.totalDebit),
                    totalIncome: roundMoney(bucket.totalIncome),
                    totalSpendings: roundMoney(bucket.totalSpendings),
                    totalSavings: roundMoney(bucket.totalIncome - bucket.totalSpendings),
                    transactionCount: bucket.transactionCount,
                    topCategory: categoryWiseSpendings[0] || null,
                    categoryWiseSpendings,
                    paymentMethodWiseSpendings
                };
            });
        if (filters.months && filters.months > 0) {
            months = months.slice(0, filters.months);
        }
        return {
            statusCode: 200,
            success: true,
            message: "Monthly History Fetched Successfully!",
            currentMonth,
            months
        };
    } catch (err) {
        console.log(`Get Monthly History Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
export {
    createTransactionService,
    transferService,
    getTransactionsService,
    exportTransactionsService,
    updateTransactionService,
    getTransactionByIdService,
    deleteTransactionService,
    getSpendingSummaryService,
    getMonthlyHistoryService
};
