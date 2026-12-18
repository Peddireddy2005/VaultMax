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
import { formatTimeline } from "../utils/date.utils.js";
import {
    PAYMENT_METHODS,
    AMOUNT_ERROR_MESSAGE,
    isValidAmount,
    getAccountBalanceWithSession,
    isPaymentMethodValidForSource,
    normalizePersonName,
    roundMoney
} from "../utils/finance.utils.js";
/**
 * - POST /api/v1/borrow-lend
 * @body { name, type, amount, details?, accountId?, paymentMethod? }
 * @returns { statusCode, success, message, record, personBalance, transactionId?, ledgerId?, updatedAccountBalance? }
 * - Validate person name, entry type (LEND | BORROW), and positive amount
 * - When LEND: validate accountId & paymentMethod, verify balance, and atomically create LEND Transaction, DEBIT Ledger, and BorrowLend record
 * - When BORROW: save BorrowLend record preserving full history
 * - Return saved record and updated post-settlement balance for that person
 */
const createBorrowLendService = async (
    userId,
    name,
    type,
    amount,
    details,
    accountId,
    paymentMethod
) => {
    const normalizedName = normalizePersonName(name);
    if (!normalizedName) {
        return {
            statusCode: 400,
            success: false,
            message: "Person name is required!"
        };
    }
    if (type !== "LEND" && type !== "BORROW") {
        return {
            statusCode: 400,
            success: false,
            message: "Type should be either LEND or BORROW!"
        };
    }
    if (!isValidAmount(amount)) {
        return {
            statusCode: 400,
            success: false,
            message: AMOUNT_ERROR_MESSAGE
        };
    }
    const trimmedDetails = details?.trim() || "";
    if (type === "BORROW") {
        try {
            const record = await BorrowLend.create({
                id: "BL-" + randomUUID(),
                userId,
                name: normalizedName,
                type,
                amount,
                details: trimmedDetails
            });
            const personBalance = await record.getBalance();
            return {
                statusCode: 201,
                success: true,
                message: "Borrow/Lend Record Created Successfully!",
                record,
                personBalance
            };
        } catch (err) {
            console.log(`Create BorrowLend Service is failed: `, err.message);
            return {
                statusCode: 500,
                success: false,
                message: "Internal Server Error!"
            };
        }
    }
    if (!accountId || !accountId.trim() || !paymentMethod) {
        return {
            statusCode: 400,
            success: false,
            message: "accountId and paymentMethod are required when lending money!"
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
        await lockAccountForUpdate(account.id, session);
        const currentAccountBalance = await getAccountBalanceWithSession(account.id, session);
        if (currentAccountBalance < amount) {
            await session.abortTransaction();
            return {
                statusCode: 400,
                success: false,
                message: "Insufficient balance in the selected account!"
            };
        }
        const [transaction] = await Transaction.create(
            [
                {
                    id: "TRAN-" + randomUUID(),
                    accountId: account.id,
                    amount,
                    details: trimmedDetails || `Lent to ${normalizedName}`,
                    paymentMethod,
                    category: "LEND",
                    timeline: formatTimeline()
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
                    type: "DEBIT",
                    direction: "OUT",
                    amount
                }
            ],
            { session }
        );
        const [record] = await BorrowLend.create(
            [
                {
                    id: "BL-" + randomUUID(),
                    userId,
                    name: normalizedName,
                    type: "LEND",
                    amount,
                    details: trimmedDetails,
                    accountId: account.id,
                    paymentMethod,
                    transactionId: transaction.id
                }
            ],
            { session }
        );
        const personBalance = await record.getBalance(session);
        const updatedAccountBalance = await getAccountBalanceWithSession(account.id, session);
        await session.commitTransaction();
        return {
            statusCode: 201,
            success: true,
            message: "Lend Record & Debit Transaction Created Successfully!",
            record,
            personBalance,
            transactionId: transaction.id,
            ledgerId: ledger.id,
            updatedAccountBalance
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        if (isWriteConflict(err)) {
            return { statusCode: 409, success: false, message: CONFLICT_MESSAGE };
        }
        console.log(`Create BorrowLend Service is failed: `, err.message);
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
 * - GET /api/v1/borrow-lend
 * @query { name?, type? }
 * @returns { statusCode, success, message, records }
 * - Fetch full BorrowLend history for userId with optional person/type filters
 * - Send Response
 */
const getBorrowLendRecordsService = async (userId, filters) => {
    try {
        if (
            filters.type &&
            filters.type !== "LEND" &&
            filters.type !== "BORROW" &&
            filters.type !== "SETTLED" &&
            filters.type !== "PARTIAL_SETTLED"
        ) {
            return {
                statusCode: 400,
                success: false,
                message: "Type should be LEND, BORROW, SETTLED, or PARTIAL_SETTLED!"
            };
        }
        const query = { userId };
        if (filters.name?.trim()) {
            query.name = normalizePersonName(filters.name);
        }
        if (filters.type) {
            query.type = filters.type;
        }
        const records = await BorrowLend.find(query).sort({ createdAt: -1, _id: -1 });
        return {
            statusCode: 200,
            success: true,
            message: "Borrow/Lend Records Fetched Successfully!",
            records
        };
    } catch (err) {
        console.log(`Get BorrowLend Records Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/borrow-lend/balances
 * @returns { statusCode, success, message, balances, overall }
 * - Aggregate post-settlement LEND/BORROW balances for every person using getAllPersonBalances()
 * - Compute overall totals across all people
 */
const getAllPersonBalancesService = async (userId) => {
    try {
        const sampleRecord = await BorrowLend.findOne({ userId });
        if (!sampleRecord) {
            return {
                statusCode: 200,
                success: true,
                message: "Person Balances Fetched Successfully!",
                balances: [],
                overall: { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 }
            };
        }
        const balances = await sampleRecord.getAllPersonBalances();
        const overallRaw = balances.reduce(
            (acc, person) => ({
                totalLend: acc.totalLend + person.totalLend,
                totalBorrow: acc.totalBorrow + person.totalBorrow,
                partialSettled: acc.partialSettled + (person.partialSettled || 0),
                balance: acc.balance + person.balance
            }),
            { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 }
        );
        const overall = {
            totalLend: roundMoney(overallRaw.totalLend),
            totalBorrow: roundMoney(overallRaw.totalBorrow),
            partialSettled: roundMoney(overallRaw.partialSettled),
            balance: roundMoney(overallRaw.balance)
        };
        return {
            statusCode: 200,
            success: true,
            message: "Person Balances Fetched Successfully!",
            balances,
            overall
        };
    } catch (err) {
        console.log(`Get All Person Balances Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/borrow-lend/balances/:name
 * @returns { statusCode, success, message, name, balance, records }
 * - Compute post-settlement balance for a specific person and return all their records
 */
const getPersonBalanceService = async (userId, name) => {
    try {
        const normalizedName = normalizePersonName(name);
        if (!normalizedName) {
            return {
                statusCode: 400,
                success: false,
                message: "Person name is required!"
            };
        }
        const records = await BorrowLend.find({
            userId,
            name: normalizedName
        }).sort({ createdAt: -1, _id: -1 });
        if (records.length === 0) {
            return {
                statusCode: 200,
                success: true,
                message: "Person Balance Fetched Successfully!",
                name: normalizedName,
                balance: { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 },
                records: [],
                activeRecords: []
            };
        }
        const activeRecords = [];
        for (const rec of records) {
            if (rec.type === "SETTLED") {
                break;
            }
            if (rec.type === "LEND" || rec.type === "BORROW") {
                activeRecords.push(rec);
            }
        }
        const balance = await records[0].getBalance();
        return {
            statusCode: 200,
            success: true,
            message: "Person Balance Fetched Successfully!",
            name: normalizedName,
            balance,
            records,
            activeRecords
        };
    } catch (err) {
        console.log(`Get Person Balance Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - POST /api/v1/borrow-lend/settle
 * @body { name, accountId, paymentMethod, amount?, details? }
 * @returns { statusCode, success, message, settled, settlementType, settledAmount, personBalance }
 * - Validate person, account ownership, paymentMethod compatibility, and optional partial/full amount
 * - Verify unsettled balance exists (and sufficient account funds if user owes money)
 * - Execute ACID settlement (PARTIAL_SETTLED when amount < |balance|, full SETTLED when amount === |balance|)
 */
const settleBorrowLendService = async (userId, name, accountId, paymentMethod, details, amount) => {
    try {
        const normalizedName = normalizePersonName(name);
        if (!normalizedName) {
            return {
                statusCode: 400,
                success: false,
                message: "Person name is required!"
            };
        }
        if (!PAYMENT_METHODS.includes(paymentMethod)) {
            return {
                statusCode: 400,
                success: false,
                message: "Payment method should be CASH, UPI, or CARD!"
            };
        }
        if (amount !== undefined && (typeof amount !== "number" || !Number.isFinite(amount))) {
            return {
                statusCode: 400,
                success: false,
                message: "Settlement amount must be a valid number!"
            };
        }
        const [account, record] = await Promise.all([
            Account.findOne({ id: accountId, userId }),
            BorrowLend.findOne({ userId, name: normalizedName })
        ]);
        if (!account) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        if (!isPaymentMethodValidForSource(paymentMethod, account.source)) {
            return {
                statusCode: 400,
                success: false,
                message:
                    paymentMethod === "CASH"
                        ? "CASH payment method can only be used with a CASH account!"
                        : "UPI and CARD payment methods can only be used with a BANK ACCOUNT!"
            };
        }
        if (!record) {
            return {
                statusCode: 404,
                success: false,
                message: "No Borrow/Lend records found for this person!"
            };
        }
        const currentBalance = await record.getBalance();
        if (
            currentBalance.totalLend === 0 &&
            currentBalance.totalBorrow === 0 &&
            (currentBalance.partialSettled || 0) === 0
        ) {
            return {
                statusCode: 400,
                success: false,
                message: "No unsettled balance to settle!"
            };
        }
        const absBalance = Math.round(Math.abs(currentBalance.balance) * 100) / 100;
        let effectiveAmount = absBalance;
        if (absBalance === 0) {
            if (amount !== undefined && amount > 0) {
                return {
                    statusCode: 400,
                    success: false,
                    message: "Net balance is ₹0; omit amount to close equal Lend & Borrow records!"
                };
            }
            effectiveAmount = 0;
        } else if (amount !== undefined) {
            const roundedAmount = Math.round(amount * 100) / 100;
            if (roundedAmount <= 0) {
                return {
                    statusCode: 400,
                    success: false,
                    message: "Settlement amount must be greater than 0!"
                };
            }
            if (roundedAmount > absBalance + 0.0001) {
                return {
                    statusCode: 400,
                    success: false,
                    message: `Settlement amount cannot exceed the remaining net balance of ₹${absBalance}!`
                };
            }
            effectiveAmount = Math.min(roundedAmount, absBalance);
        }
        if (currentBalance.balance < 0 && effectiveAmount > 0) {
            const accountBalance = await account.getBalance();
            if (accountBalance < effectiveAmount) {
                return {
                    statusCode: 400,
                    success: false,
                    message: "Insufficient balance in selected account to settle!"
                };
            }
        }
        const settlementResult = await record.getSettled(
            accountId,
            paymentMethod,
            details,
            effectiveAmount
        );
        if (!settlementResult.settled) {
            if (settlementResult.reason === "CONFLICT") {
                return { statusCode: 409, success: false, message: CONFLICT_MESSAGE };
            }
            if (settlementResult.reason === "INSUFFICIENT_FUNDS") {
                return {
                    statusCode: 400,
                    success: false,
                    message: "Insufficient balance in selected account to settle!"
                };
            }
            return {
                statusCode: 500,
                success: false,
                message: "Settlement failed and was rolled back!"
            };
        }
        const personBalance = await record.getBalance();
        const isPartial = settlementResult.settlementType === "PARTIAL";
        return {
            statusCode: 200,
            success: true,
            message: isPartial
                ? "Partial Settlement Recorded Successfully!"
                : "Balance Settled Successfully!",
            settled: true,
            settlementType: settlementResult.settlementType,
            settledAmount: settlementResult.settledAmount,
            personBalance
        };
    } catch (err) {
        console.log(`Settle BorrowLend Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - POST /api/v1/borrow-lend/free
 * @body { name, details? }
 * @returns { statusCode, success, message, waived, personBalance }
 * - Validate person exists and has an owed lending balance strictly under ₹40 (0 < balance < 40)
 * - Settle via BorrowLend.waiveBalance(details) without crediting any Cash/Bank account
 */
const freeBorrowLendService = async (userId, name, details) => {
    try {
        const normalizedName = normalizePersonName(name);
        if (!normalizedName) {
            return {
                statusCode: 400,
                success: false,
                message: "Person name is required!"
            };
        }
        const record = await BorrowLend.findOne({ userId, name: normalizedName });
        if (!record) {
            return {
                statusCode: 404,
                success: false,
                message: "No Borrow/Lend records found for this person!"
            };
        }
        const currentBalance = await record.getBalance();
        if (currentBalance.totalLend === 0 && currentBalance.totalBorrow === 0) {
            return {
                statusCode: 400,
                success: false,
                message: "No unsettled balance to free!"
            };
        }
        if (currentBalance.balance <= 0) {
            return {
                statusCode: 400,
                success: false,
                message: "Free amount is only available when the person owes you money!"
            };
        }
        if (currentBalance.balance >= 40) {
            return {
                statusCode: 400,
                success: false,
                message: "Free amount is only available when the owed balance is less than ₹40!"
            };
        }
        const waived = await record.waiveBalance(details);
        if (!waived) {
            return {
                statusCode: 500,
                success: false,
                message: "Failed to waive balance!"
            };
        }
        const personBalance = await record.getBalance();
        return {
            statusCode: 200,
            success: true,
            message: "Amount redeemed & settled without crediting any account!",
            waived: true,
            personBalance
        };
    } catch (err) {
        console.log(`Free BorrowLend Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - DELETE /api/v1/borrow-lend/:recordId
 * @returns { statusCode, success, message, deletedRecordId, personBalance }
 * - Removes a BORROW entry that was recorded by mistake (BORROW touches no account, so nothing else to undo)
 * - LEND entries are backed by a debit transaction: they are removed by deleting that transaction
 * - Settlement entries are backed by account movements and are never deletable
 * - Blocked once any settlement exists after the entry, because the settled amount was computed against it
 */
const deleteBorrowLendRecordService = async (userId, recordId) => {
    try {
        if (!recordId || !recordId.trim()) {
            return {
                statusCode: 400,
                success: false,
                message: "Record Id is required!"
            };
        }
        const record = await BorrowLend.findOne({ id: recordId, userId });
        if (!record) {
            return {
                statusCode: 404,
                success: false,
                message: "Borrow/Lend record not Found!"
            };
        }
        if (record.type === "LEND") {
            return {
                statusCode: 400,
                success: false,
                message:
                    "A LEND entry is linked to a debit transaction. Delete that transaction from the Transactions tab instead!"
            };
        }
        if (record.type !== "BORROW") {
            return {
                statusCode: 400,
                success: false,
                message: "Settlement entries can't be deleted!"
            };
        }
        const settlementAfter = await BorrowLend.findOne({
            userId,
            name: record.name,
            type: { $in: ["SETTLED", "PARTIAL_SETTLED"] },
            $or: record.createdAt
                ? [
                      { createdAt: { $gt: record.createdAt } },
                      { createdAt: record.createdAt, _id: { $gt: record._id } }
                  ]
                : [{ _id: { $gt: record._id } }]
        });
        if (settlementAfter) {
            return {
                statusCode: 400,
                success: false,
                message:
                    "Cannot delete this entry because a settlement has already been recorded for this person!"
            };
        }
        await BorrowLend.deleteOne({ id: record.id, userId });
        const remaining = await BorrowLend.findOne({ userId, name: record.name });
        const personBalance = remaining
            ? await remaining.getBalance()
            : { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 };
        return {
            statusCode: 200,
            success: true,
            message: "Borrow Record Deleted Successfully!",
            deletedRecordId: record.id,
            personBalance
        };
    } catch (err) {
        console.log(`Delete BorrowLend Record Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
export {
    deleteBorrowLendRecordService,
    createBorrowLendService,
    getBorrowLendRecordsService,
    getAllPersonBalancesService,
    getPersonBalanceService,
    settleBorrowLendService,
    freeBorrowLendService
};
