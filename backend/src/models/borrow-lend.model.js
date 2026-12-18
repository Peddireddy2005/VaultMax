import mongoose from "mongoose";
import { randomUUID } from "crypto";
import Transaction from "./transaction.model.js";
import Ledger from "./ledger.model.js";
import { isWriteConflict, lockAccountForUpdate } from "../utils/account-lock.utils.js";
import { formatTimeline } from "../utils/date.utils.js";
import { getAccountBalanceWithSession, roundMoney } from "../utils/finance.utils.js";
const borrowLendSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: [true, "Id is required for creating account"],
            unique: [true, "Id already existed"],
            index: true
        },
        userId: {
            type: String,
            required: [true, "UserId is required fro creating account"],
            index: true
        },
        name: {
            type: String,
            required: [true, "person name"],
            lowercase: true
        },
        type: {
            type: String,
            enum: {
                values: ["LEND", "BORROW", "SETTLED", "PARTIAL_SETTLED"],
                message: "type should be lend, borrow, settled, or partial_settled"
            }
        },
        amount: {
            type: Number,
            required: [true, "Amount is required to create Transaction"],
            min: [0, "Amount can't be in negative"]
        },
        details: {
            type: String,
            trim: true,
            default: ""
        },
        accountId: {
            type: String,
            index: true
        },
        paymentMethod: {
            type: String,
            enum: {
                values: ["CASH", "UPI", "CARD"],
                message: "paymentMethod should be CASH, UPI, or CARD"
            }
        },
        transactionId: {
            type: String
        },
        settlementDirection: {
            type: String,
            enum: {
                values: ["IN", "OUT"],
                message: "settlementDirection should be IN or OUT"
            }
        }
    },
    {
        timestamps: true
    }
);
borrowLendSchema.index({ id: 1, userId: 1 });
borrowLendSchema.index({ userId: 1, name: 1, type: 1, createdAt: -1 });
borrowLendSchema.methods.getBalance = async function (session) {
    const lastSettlementQuery = BorrowLend.findOne({
        userId: this.userId,
        name: this.name,
        type: "SETTLED"
    })
        .sort({ createdAt: -1, _id: -1 })
        .select({ _id: 1, createdAt: 1 });
    if (session) {
        lastSettlementQuery.session(session);
    }
    const lastSettlement = await lastSettlementQuery.lean();
    const matchFilter = {
        userId: this.userId,
        name: this.name,
        type: { $in: ["LEND", "BORROW", "PARTIAL_SETTLED"] }
    };
    if (lastSettlement) {
        matchFilter.$or = lastSettlement.createdAt
            ? [
                  { createdAt: { $gt: lastSettlement.createdAt } },
                  { createdAt: lastSettlement.createdAt, _id: { $gt: lastSettlement._id } }
              ]
            : [{ _id: { $gt: lastSettlement._id } }];
    }
    const balanceAggregate = BorrowLend.aggregate([
        { $match: matchFilter },
        {
            $group: {
                _id: null,
                totalLend: {
                    $sum: {
                        $cond: [{ $eq: ["$type", "LEND"] }, "$amount", 0]
                    }
                },
                totalBorrow: {
                    $sum: {
                        $cond: [{ $eq: ["$type", "BORROW"] }, "$amount", 0]
                    }
                },
                partialIn: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$type", "PARTIAL_SETTLED"] },
                                    { $eq: ["$settlementDirection", "IN"] }
                                ]
                            },
                            "$amount",
                            0
                        ]
                    }
                },
                partialOut: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$type", "PARTIAL_SETTLED"] },
                                    { $eq: ["$settlementDirection", "OUT"] }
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
                totalLend: "$totalLend",
                totalBorrow: "$totalBorrow",
                partialSettled: { $subtract: ["$partialIn", "$partialOut"] },
                balance: {
                    $subtract: [
                        { $subtract: ["$totalLend", "$totalBorrow"] },
                        { $subtract: ["$partialIn", "$partialOut"] }
                    ]
                }
            }
        }
    ]);
    if (session) {
        balanceAggregate.session(session);
    }
    const balanceData = await balanceAggregate;
    if (balanceData.length === 0) {
        return { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 };
    }
    return {
        totalLend: roundMoney(balanceData[0].totalLend),
        totalBorrow: roundMoney(balanceData[0].totalBorrow),
        partialSettled: roundMoney(balanceData[0].partialSettled),
        balance: roundMoney(balanceData[0].balance)
    };
};
borrowLendSchema.methods.getAllPersonBalances = async function (session) {
    const allBalancesAggregate = BorrowLend.aggregate([
        { $match: { userId: this.userId } },
        { $sort: { name: 1, createdAt: 1, _id: 1 } },
        {
            $group: {
                _id: "$name",
                records: {
                    $push: {
                        type: "$type",
                        amount: "$amount",
                        settlementDirection: "$settlementDirection"
                    }
                }
            }
        },
        {
            $project: {
                _id: 0,
                name: "$_id",
                totals: {
                    $reduce: {
                        input: "$records",
                        initialValue: { totalLend: 0, totalBorrow: 0, partialSettled: 0 },
                        in: {
                            $cond: [
                                { $eq: ["$$this.type", "SETTLED"] },
                                { totalLend: 0, totalBorrow: 0, partialSettled: 0 },
                                {
                                    totalLend: {
                                        $add: [
                                            "$$value.totalLend",
                                            {
                                                $cond: [
                                                    { $eq: ["$$this.type", "LEND"] },
                                                    "$$this.amount",
                                                    0
                                                ]
                                            }
                                        ]
                                    },
                                    totalBorrow: {
                                        $add: [
                                            "$$value.totalBorrow",
                                            {
                                                $cond: [
                                                    { $eq: ["$$this.type", "BORROW"] },
                                                    "$$this.amount",
                                                    0
                                                ]
                                            }
                                        ]
                                    },
                                    partialSettled: {
                                        $add: [
                                            "$$value.partialSettled",
                                            {
                                                $cond: [
                                                    { $eq: ["$$this.type", "PARTIAL_SETTLED"] },
                                                    {
                                                        $cond: [
                                                            {
                                                                $eq: [
                                                                    "$$this.settlementDirection",
                                                                    "IN"
                                                                ]
                                                            },
                                                            "$$this.amount",
                                                            { $multiply: ["$$this.amount", -1] }
                                                        ]
                                                    },
                                                    0
                                                ]
                                            }
                                        ]
                                    }
                                }
                            ]
                        }
                    }
                }
            }
        },
        {
            $project: {
                name: 1,
                totalLend: "$totals.totalLend",
                totalBorrow: "$totals.totalBorrow",
                partialSettled: "$totals.partialSettled",
                balance: {
                    $subtract: [
                        { $subtract: ["$totals.totalLend", "$totals.totalBorrow"] },
                        "$totals.partialSettled"
                    ]
                }
            }
        },
        { $sort: { name: 1 } }
    ]);
    if (session) {
        allBalancesAggregate.session(session);
    }
    const balances = await allBalancesAggregate;
    return balances.map((person) => ({
        ...person,
        totalLend: roundMoney(person.totalLend),
        totalBorrow: roundMoney(person.totalBorrow),
        partialSettled: roundMoney(person.partialSettled),
        balance: roundMoney(person.balance)
    }));
};
borrowLendSchema.methods.getSettled = async function (accountId, method, details, settleAmount) {
    if (!accountId || !accountId.trim()) {
        return { settled: false };
    }
    const session = await mongoose.startSession();
    try {
        session.startTransaction({
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" }
        });
        const { totalLend, totalBorrow, partialSettled, balance } = await this.getBalance(session);
        if (totalLend === 0 && totalBorrow === 0 && partialSettled === 0) {
            await session.abortTransaction();
            return { settled: false };
        }
        const absBalance = Math.round(Math.abs(balance) * 100) / 100;
        const requestedAmount =
            settleAmount !== undefined && settleAmount !== null
                ? Math.round(settleAmount * 100) / 100
                : absBalance;
        if (absBalance === 0) {
            if (requestedAmount > 0) {
                await session.abortTransaction();
                return { settled: false };
            }
        } else if (requestedAmount <= 0 || requestedAmount > absBalance + 0.0001) {
            await session.abortTransaction();
            return { settled: false };
        }
        const effectiveAmount = absBalance === 0 ? 0 : Math.min(requestedAmount, absBalance);
        const remainingAfter = Math.round((absBalance - effectiveAmount) * 100) / 100;
        const isPartial = absBalance > 0 && remainingAfter > 0;
        const recordType = isPartial ? "PARTIAL_SETTLED" : "SETTLED";
        const direction = isPartial ? (balance > 0 ? "IN" : "OUT") : undefined;
        const settlementDetails =
            details?.trim() ||
            (isPartial ? `Partial settlement with ${this.name}` : `Settlement with ${this.name}`);
        if (effectiveAmount > 0) {
            const ledgerType = balance > 0 ? "CREDIT" : "DEBIT";
            // Paying someone back debits the account: lock it, then verify funds inside this same
            // transaction so a concurrent spend can't slip between the check and the debit
            if (ledgerType === "DEBIT") {
                await lockAccountForUpdate(accountId, session);
                const accountBalance = await getAccountBalanceWithSession(accountId, session);
                if (accountBalance < effectiveAmount) {
                    await session.abortTransaction();
                    return { settled: false, reason: "INSUFFICIENT_FUNDS" };
                }
            }
            const [transaction] = await Transaction.create(
                [
                    {
                        id: "TRAN-" + randomUUID(),
                        accountId,
                        amount: effectiveAmount,
                        details: settlementDetails,
                        category: "SETTLEMENT",
                        timeline: formatTimeline(),
                        paymentMethod: method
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
                        type: ledgerType,
                        direction: ledgerType === "CREDIT" ? "IN" : "OUT",
                        amount: effectiveAmount
                    }
                ],
                { session }
            );
        }
        await BorrowLend.create(
            [
                {
                    id: "BL-" + randomUUID(),
                    userId: this.userId,
                    name: this.name,
                    type: recordType,
                    amount: effectiveAmount,
                    details: settlementDetails,
                    ...(direction && { settlementDirection: direction })
                }
            ],
            { session }
        );
        await session.commitTransaction();
        return {
            settled: true,
            settlementType: isPartial ? "PARTIAL" : "FULL",
            settledAmount: effectiveAmount
        };
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        if (isWriteConflict(err)) {
            return { settled: false, reason: "CONFLICT" };
        }
        console.error("Settlement transaction failed, rolled back:", err);
        return { settled: false };
    } finally {
        await session.endSession();
    }
};
/**
 * Waives/redeems an owed lending balance strictly under 40 (`0 < balance < 40`)
 * by creating a `SETTLED` record without crediting any Cash/Bank account.
 */
borrowLendSchema.methods.waiveBalance = async function (details) {
    const session = await mongoose.startSession();
    try {
        session.startTransaction({
            readConcern: { level: "snapshot" },
            writeConcern: { w: "majority" }
        });
        const { balance } = await this.getBalance(session);
        if (balance <= 0 || balance >= 40) {
            await session.abortTransaction();
            return false;
        }
        const waiveDetails = details?.trim() || `Redeemed / Waived (Free) with ${this.name}`;
        await BorrowLend.create(
            [
                {
                    id: "BL-" + randomUUID(),
                    userId: this.userId,
                    name: this.name,
                    type: "SETTLED",
                    amount: balance,
                    details: waiveDetails
                }
            ],
            { session }
        );
        await session.commitTransaction();
        return true;
    } catch (err) {
        if (session.inTransaction()) {
            await session.abortTransaction();
        }
        console.error("Waive balance transaction failed, rolled back:", err);
        return false;
    } finally {
        await session.endSession();
    }
};
const BorrowLend = mongoose.model("borrowLend", borrowLendSchema);
export default BorrowLend;
