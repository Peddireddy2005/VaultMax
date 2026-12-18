import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import Account from "../models/account.model.js";
import Ledger from "../models/ledger.model.js";
import Transaction from "../models/transaction.model.js";
import { formatTimeline } from "../utils/date.utils.js";
import {
    ACCOUNT_SOURCES,
    PAYMENT_METHODS,
    TRANSACTION_CATEGORIES,
    LOAN_MANAGED_CATEGORIES,
    AMOUNT_ERROR_MESSAGE,
    isValidAmount,
    isValidAmountOrZero,
    getAccountBalanceWithSession,
    isPaymentMethodValidForSource,
    roundMoney
} from "../utils/finance.utils.js";
/**
 * - POST /api/v1/accounts
 * @body { source, name, initialBalance? }
 * @returns if true { statusCode, success, message, account } else { statusCode, success, message }
 * - Validate source and account name
 * - Prevent duplicate account name for the same user
 * - Create account (and optional initial balance Transaction + Ledger inside ACID session)
 * - Send Response
 */
const createAccountService = async (userId, source, name, initialBalance = 0) => {
    const trimmedName = name.trim();
    if (!trimmedName) {
        return {
            statusCode: 400,
            success: false,
            message: "Account name is required!"
        };
    }
    if (!ACCOUNT_SOURCES.includes(source)) {
        return {
            statusCode: 400,
            success: false,
            message: "Source should be either CASH or BANK ACCOUNT!"
        };
    }
    if (!isValidAmountOrZero(initialBalance)) {
        return {
            statusCode: 400,
            success: false,
            message:
                "Initial balance must be zero or a positive amount with at most 2 decimal places!"
        };
    }
    const session = await mongoose.startSession();
    try {
        session.startTransaction({
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" }
        });
        const existingAccounts = await Account.find({ userId }).session(session);
        const duplicate = existingAccounts.some(
            (acc) => acc.name.trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (duplicate) {
            await session.abortTransaction();
            return {
                statusCode: 409,
                success: false,
                message: "Account with this name already exists!"
            };
        }
        const accountId = "ACC-" + randomUUID();
        const [account] = await Account.create(
            [
                {
                    id: accountId,
                    userId,
                    source,
                    name: trimmedName
                }
            ],
            { session }
        );
        if (initialBalance > 0) {
            const defaultMethod = source === "CASH" ? "CASH" : "UPI";
            const [transaction] = await Transaction.create(
                [
                    {
                        id: "TRAN-" + randomUUID(),
                        accountId,
                        amount: initialBalance,
                        details: `Initial balance added to ${trimmedName}`,
                        paymentMethod: defaultMethod,
                        category: "MONEY RECEIVED",
                        timeline: formatTimeline()
                    }
                ],
                { session }
            );
            await Ledger.create(
                [
                    {
                        id: "LDR-" + randomUUID(),
                        accountId,
                        transactionId: transaction.id,
                        type: "CREDIT",
                        direction: "IN",
                        amount: initialBalance
                    }
                ],
                { session }
            );
        }
        await session.commitTransaction();
        return {
            statusCode: 201,
            success: true,
            message: "Account Created Successfully!",
            account: {
                id: account.id,
                userId: account.userId,
                source: account.source,
                name: account.name,
                balance: initialBalance
            }
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        console.log(`Create Account Service is failed: `, err.message);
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
 * - GET /api/v1/accounts
 * @returns { statusCode, success, message, accounts, totalBalance }
 * - Fetch all accounts for userId
 * - Compute live balance for each account and combined totalBalance
 * - Send Response
 */
const getAccountsService = async (userId) => {
    try {
        const accounts = await Account.find({ userId }).sort({ createdAt: 1 });
        const accountsWithBalance = await Promise.all(
            accounts.map(async (account) => {
                const balance = await account.getBalance();
                return {
                    id: account.id,
                    userId: account.userId,
                    source: account.source,
                    name: account.name,
                    balance
                };
            })
        );
        const totalBalance = roundMoney(
            accountsWithBalance.reduce((sum, acc) => sum + acc.balance, 0)
        );
        return {
            statusCode: 200,
            success: true,
            message: "Accounts Fetched Successfully!",
            accounts: accountsWithBalance,
            totalBalance
        };
    } catch (err) {
        console.log(`Get Accounts Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - GET /api/v1/accounts/:accountId
 * @returns { statusCode, success, message, account }
 * - Fetch single account belonging to userId
 * - Compute live balance
 * - Send Response
 */
const getAccountByIdService = async (userId, accountId) => {
    try {
        const account = await Account.findOne({ id: accountId, userId });
        if (!account) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        const balance = await account.getBalance();
        return {
            statusCode: 200,
            success: true,
            message: "Account Fetched Successfully!",
            account: {
                id: account.id,
                userId: account.userId,
                source: account.source,
                name: account.name,
                balance
            }
        };
    } catch (err) {
        console.log(`Get Account By Id Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - POST /api/v1/accounts/:accountId/add-funds
 * @body { amount, details?, category?, paymentMethod? }
 * @returns { statusCode, success, message, account, transactionId, ledgerId }
 * - Validate amount, account ownership, and paymentMethod compatibility
 * - Create CREDIT Transaction and Ledger entry inside ACID session
 * - Send Response with updated balance
 */
const addFundsService = async (userId, accountId, amount, details, category, paymentMethod) => {
    if (!isValidAmount(amount)) {
        return {
            statusCode: 400,
            success: false,
            message: AMOUNT_ERROR_MESSAGE
        };
    }
    const resolvedCategory = category || "MONEY RECEIVED";
    if (!TRANSACTION_CATEGORIES.includes(resolvedCategory)) {
        return {
            statusCode: 400,
            success: false,
            message: "Invalid transaction category!"
        };
    }
    if (LOAN_MANAGED_CATEGORIES.includes(resolvedCategory)) {
        return {
            statusCode: 400,
            success: false,
            message: "LEND and SETTLEMENT entries are created from the Borrow/Lend section!"
        };
    }
    if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod)) {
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
        const resolvedMethod = paymentMethod || (account.source === "CASH" ? "CASH" : "UPI");
        if (!isPaymentMethodValidForSource(resolvedMethod, account.source)) {
            await session.abortTransaction();
            return {
                statusCode: 400,
                success: false,
                message:
                    account.source === "CASH"
                        ? "CASH account only accepts CASH payment method!"
                        : "BANK ACCOUNT only accepts UPI or CARD payment method!"
            };
        }
        const [transaction] = await Transaction.create(
            [
                {
                    id: "TRAN-" + randomUUID(),
                    accountId: account.id,
                    amount,
                    details: details?.trim() || `Added funds to ${account.name}`,
                    paymentMethod: resolvedMethod,
                    category: resolvedCategory,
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
                    type: "CREDIT",
                    direction: "IN",
                    amount
                }
            ],
            { session }
        );
        const updatedBalance = await getAccountBalanceWithSession(account.id, session);
        await session.commitTransaction();
        return {
            statusCode: 200,
            success: true,
            message: "Funds Added Successfully!",
            account: {
                id: account.id,
                userId: account.userId,
                source: account.source,
                name: account.name,
                balance: updatedBalance
            },
            transactionId: transaction.id,
            ledgerId: ledger.id
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        console.log(`Add Funds Service is failed: `, err.message);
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
 * - PATCH /api/v1/accounts/:accountId
 * @body { name }
 * @returns { statusCode, success, message, account }
 * - Validate name and check duplicate name for user
 * - Update account name
 * - Send Response
 */
const updateAccountService = async (userId, accountId, name) => {
    try {
        const trimmedName = name.trim();
        if (!trimmedName) {
            return {
                statusCode: 400,
                success: false,
                message: "Account name is required!"
            };
        }
        const account = await Account.findOne({ id: accountId, userId });
        if (!account) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        const otherAccounts = await Account.find({ userId, id: { $ne: accountId } });
        const duplicate = otherAccounts.some(
            (acc) => acc.name.trim().toLowerCase() === trimmedName.toLowerCase()
        );
        if (duplicate) {
            return {
                statusCode: 409,
                success: false,
                message: "Another account with this name already exists!"
            };
        }
        account.name = trimmedName;
        await account.save();
        const balance = await account.getBalance();
        return {
            statusCode: 200,
            success: true,
            message: "Account Updated Successfully!",
            account: {
                id: account.id,
                userId: account.userId,
                source: account.source,
                name: account.name,
                balance
            }
        };
    } catch (err) {
        console.log(`Update Account Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
/**
 * - DELETE /api/v1/accounts/:accountId
 * @returns { statusCode, success, message, deletedAccountId }
 * - Only a source with NO history can be deleted: the ledger is immutable, so removing an account that has
 *   entries would orphan them and silently change totals
 * - Typical use: a source created by mistake
 */
const deleteAccountService = async (userId, accountId) => {
    try {
        const account = await Account.findOne({ id: accountId, userId });
        if (!account) {
            return {
                statusCode: 404,
                success: false,
                message: "Account not Found!"
            };
        }
        const [ledgerCount, transactionCount] = await Promise.all([
            Ledger.countDocuments({ accountId: account.id }),
            Transaction.countDocuments({ accountId: account.id })
        ]);
        if (ledgerCount > 0 || transactionCount > 0) {
            return {
                statusCode: 409,
                success: false,
                message:
                    "This source has transaction history and can't be deleted. Only unused sources can be removed!"
            };
        }
        await Account.deleteOne({ id: account.id, userId });
        return {
            statusCode: 200,
            success: true,
            message: "Account Deleted Successfully!",
            deletedAccountId: account.id
        };
    } catch (err) {
        console.log(`Delete Account Service is failed: `, err.message);
        return {
            statusCode: 500,
            success: false,
            message: "Internal Server Error!"
        };
    }
};
export {
    deleteAccountService,
    createAccountService,
    getAccountsService,
    getAccountByIdService,
    addFundsService,
    updateAccountService
};
