import Ledger from "../models/ledger.model.js";
const ACCOUNT_SOURCES = ["CASH", "BANK ACCOUNT"];
const PAYMENT_METHODS = ["CASH", "UPI", "CARD"];
const TRANSACTION_CATEGORIES = [
    "FASHION",
    "REPAIR",
    "TRAVEL",
    "PERSONAL CARE",
    "BREAKFAST",
    "LUNCH",
    "DINNER",
    "FOOD",
    "GROCERIES",
    "SHOPPING",
    "ENTERTAINMENT",
    "FUEL",
    "SERVICES",
    "EDUCATION",
    "BILL PAYMENTS",
    "MONEY TRANSFER",
    "SELF TRANSFER",
    "MONEY RECEIVED",
    "MISCELLANEOUS",
    "CASH WITHDRAWAL",
    "SALARY",
    "SETTLEMENT",
    "LEND",
    "OTHERS"
];
const INTERNAL_TRANSFER_CATEGORIES = ["SELF TRANSFER", "CASH WITHDRAWAL"];
const INCOME_CATEGORIES = ["SALARY", "MONEY RECEIVED"];
/**
 * Categories that are created exclusively by the Borrow/Lend module. They carry a BorrowLend link,
 * so allowing them through the generic endpoints would create orphan entries
 * (e.g. a SETTLEMENT transaction that can never be deleted).
 */
const LOAN_MANAGED_CATEGORIES = ["SETTLEMENT", "LEND"];
/**
 * Categories a monthly spending budget can target: real spending only
 * (not transfers between own accounts, income, or loan principal movements).
 */
const BUDGET_CATEGORIES = TRANSACTION_CATEGORIES.filter(
    (category) =>
        !INTERNAL_TRANSFER_CATEGORIES.includes(category) &&
        !INCOME_CATEGORIES.includes(category) &&
        !LOAN_MANAGED_CATEGORIES.includes(category)
);
const MAX_AMOUNT = 100_000_000_000; // ₹10,000 Cr — guards against overflow / absurd input
const AMOUNT_ERROR_MESSAGE = "Amount must be a positive number with at most 2 decimal places!";
/**
 * - Round a money value to 2 decimals (paise) and normalise -0 to 0
 * - Needed because summing doubles drifts (0.3 - 0.1 === 0.19999999999999998), which would otherwise
 *   reject a spend of exactly the remaining balance and show values like "-₹0.00"
 */
const roundMoney = (value) => {
    const rounded = Math.round(value * 100) / 100;
    return rounded === 0 ? 0 : rounded;
};
/**
 * - Canonical form of a person's name for Borrow/Lend: trimmed, inner whitespace collapsed, lowercase
 * - Without this "Rahul  Kumar" and "Rahul Kumar" would be tracked as two different people
 */
const normalizePersonName = (name) => name.trim().replace(/\s+/g, " ").toLowerCase();
/**
 * - A valid money amount is a finite number > 0, within MAX_AMOUNT, with at most 2 decimals (paise)
 * - Rejects NaN, Infinity (e.g. "1e999") and values like 0.001 that would silently round
 */
const isValidAmount = (amount) => {
    if (typeof amount !== "number" || !Number.isFinite(amount)) return false;
    if (amount <= 0 || amount > MAX_AMOUNT) return false;
    return Math.abs(Math.round(amount * 100) - amount * 100) < 1e-6;
};
/**
 * - Same rule as isValidAmount but allows 0 (used for an optional opening balance)
 */
const isValidAmountOrZero = (amount) => amount === 0 || isValidAmount(amount);
/**
 * - Validate that paymentMethod matches the selected account source
 * - CASH payment method is only allowed for CASH accounts
 * - UPI and CARD payment methods are only allowed for BANK ACCOUNT accounts
 */
const isPaymentMethodValidForSource = (paymentMethod, source) => {
    if (paymentMethod === "CASH") {
        return source === "CASH";
    }
    return source === "BANK ACCOUNT";
};
/**
 * - Compute live account balance from Ledger entries inside an optional ACID session
 * - Counts CREDIT and SELF(IN) as inflows, and DEBIT and SELF(OUT) as outflows
 */
const getAccountBalanceWithSession = async (accountId, session) => {
    const balanceAggregate = Ledger.aggregate([
        { $match: { accountId } },
        {
            $group: {
                _id: null,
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
                }
            }
        },
        {
            $project: {
                _id: 0,
                balance: { $subtract: ["$totalInflow", "$totalOutflow"] }
            }
        }
    ]);
    if (session) {
        balanceAggregate.session(session);
    }
    const result = await balanceAggregate;
    return result.length === 0 ? 0 : roundMoney(result[0].balance);
};
export {
    ACCOUNT_SOURCES,
    PAYMENT_METHODS,
    TRANSACTION_CATEGORIES,
    INTERNAL_TRANSFER_CATEGORIES,
    INCOME_CATEGORIES,
    LOAN_MANAGED_CATEGORIES,
    BUDGET_CATEGORIES,
    MAX_AMOUNT,
    AMOUNT_ERROR_MESSAGE,
    isValidAmount,
    isValidAmountOrZero,
    isPaymentMethodValidForSource,
    getAccountBalanceWithSession,
    roundMoney,
    normalizePersonName
};
