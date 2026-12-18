import { afterEach, beforeEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Account from "../../src/models/account.model.js";
import BorrowLend from "../../src/models/borrow-lend.model.js";
import Ledger from "../../src/models/ledger.model.js";
import Transaction from "../../src/models/transaction.model.js";
import User from "../../src/models/user.model.js";
import { loginService, registerService } from "../../src/services/auth.services.js";
import { addFundsService, createAccountService } from "../../src/services/account.services.js";
import {
    createTransactionService,
    deleteTransactionService,
    transferService
} from "../../src/services/transaction.services.js";
import { getLedgersService } from "../../src/services/ledger.services.js";
import {
    createBorrowLendService,
    freeBorrowLendService,
    getPersonBalanceService,
    settleBorrowLendService
} from "../../src/services/borrow-lend.services.js";
const createMockSession = () => {
    let active = false;
    return {
        startTransaction: mock.fn(() => {
            active = true;
        }),
        commitTransaction: mock.fn(async () => {
            active = false;
        }),
        abortTransaction: mock.fn(async () => {
            active = false;
        }),
        endSession: mock.fn(async () => undefined),
        inTransaction: () => active
    };
};
const mockChain = (value) => ({
    session: () => Promise.resolve(value),
    select: () => Object.assign(Promise.resolve(value), { session: () => Promise.resolve(value) }),
    sort: () => Promise.resolve(value)
});
// Balance-changing services lock the account document inside their transaction (see account-lock.utils)
beforeEach(() => {
    mock.method(Account, "updateOne", async () => ({ acknowledged: true }));
});
afterEach(() => {
    mock.restoreAll();
});
describe("auth.services", () => {
    it("registerService returns 409 when user already exists", async () => {
        mock.method(User, "findOne", async () => ({ id: "USR-1" }));
        const res = await registerService("Eswar", "eswar@example.com", "secret123");
        assert.equal(res.statusCode, 409);
        assert.equal(res.success, false);
    });
    it("loginService returns 401 when user is not found", async () => {
        mock.method(User, "findOne", () => ({ select: async () => null }));
        const res = await loginService("missing@example.com", "secret123");
        assert.equal(res.statusCode, 401);
        assert.equal(res.success, false);
    });
    it("loginService returns 401 when password is incorrect", async () => {
        mock.method(User, "findOne", () => ({
            select: async () => ({
                id: "USR-1",
                name: "Eswar",
                email: "eswar@example.com",
                comparePassword: async () => false
            })
        }));
        const res = await loginService("eswar@example.com", "wrongpass");
        assert.equal(res.statusCode, 401);
        assert.equal(res.success, false);
    });
    it("loginService returns 200 and token for verified user", async () => {
        mock.method(User, "findOne", () => ({
            select: async () => ({
                id: "USR-1",
                name: "Eswar",
                email: "eswar@example.com",
                comparePassword: async () => true
            })
        }));
        const res = await loginService("ESWAR@example.com", "secret123");
        assert.equal(res.statusCode, 200);
        assert.equal(res.success, true);
        assert.ok(res.token);
        assert.equal(res.user?.id, "USR-1");
    });
});
describe("account.services", () => {
    it("rejects empty name, invalid source, and negative initialBalance", async () => {
        const emptyName = await createAccountService("USR-1", "CASH", "   ");
        assert.equal(emptyName.statusCode, 400);
        const badSource = await createAccountService("USR-1", "CRYPTO", "Wallet");
        assert.equal(badSource.statusCode, 400);
        const negBal = await createAccountService("USR-1", "CASH", "Wallet", -100);
        assert.equal(negBal.statusCode, 400);
    });
    it("aborts transaction and returns 409 on duplicate account name", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        mock.method(Account, "find", () => mockChain([{ name: "Bank 1" }]));
        const res = await createAccountService("USR-1", "BANK ACCOUNT", "bank 1");
        assert.equal(res.statusCode, 409);
        assert.equal(session.abortTransaction.mock.callCount(), 1);
        assert.equal(session.endSession.mock.callCount(), 1);
    });
    it("rejects UPI addFunds on a CASH account", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        mock.method(Account, "findOne", () =>
            mockChain({ id: "ACC-1", userId: "USR-1", source: "CASH", name: "Cash" })
        );
        const res = await addFundsService("USR-1", "ACC-1", 500, "topup", "MONEY RECEIVED", "UPI");
        assert.equal(res.statusCode, 400);
        assert.equal(session.abortTransaction.mock.callCount(), 1);
    });
});
describe("transaction.services", () => {
    it("rejects CASH paymentMethod on BANK ACCOUNT", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        mock.method(Account, "findOne", () =>
            mockChain({ id: "ACC-1", userId: "USR-1", source: "BANK ACCOUNT", name: "Bank 1" })
        );
        const res = await createTransactionService("USR-1", "ACC-1", 200, "FOOD", "CASH");
        assert.equal(res.statusCode, 400);
        assert.match(res.message, /CASH account/);
        assert.equal(session.abortTransaction.mock.callCount(), 1);
    });
    it("rejects DEBIT transaction when account balance is insufficient", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        mock.method(Account, "findOne", () =>
            mockChain({ id: "ACC-1", userId: "USR-1", source: "BANK ACCOUNT", name: "Bank 1" })
        );
        mock.method(Ledger, "aggregate", () =>
            Object.assign(Promise.resolve([{ balance: 100 }]), { session: () => undefined })
        );
        const res = await createTransactionService("USR-1", "ACC-1", 500, "FOOD", "UPI");
        assert.equal(res.statusCode, 400);
        assert.match(res.message, /Insufficient balance/);
        assert.equal(session.abortTransaction.mock.callCount(), 1);
    });
    it("records SELF ledger entries (OUT and IN) during transferService", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        let lookupCount = 0;
        mock.method(Account, "findOne", () => {
            lookupCount += 1;
            return mockChain(
                lookupCount === 1
                    ? { id: "ACC-BANK", userId: "USR-1", source: "BANK ACCOUNT", name: "Bank 1" }
                    : { id: "ACC-CASH", userId: "USR-1", source: "CASH", name: "Cash" }
            );
        });
        let createdLedgers = [];
        mock.method(Ledger, "aggregate", () =>
            Object.assign(Promise.resolve([{ balance: 1000 }]), { session: () => undefined })
        );
        mock.method(Transaction, "create", async (docs) => docs);
        mock.method(Ledger, "create", async (docs) => {
            createdLedgers = docs;
            return docs;
        });
        const res = await transferService("USR-1", "ACC-BANK", "ACC-CASH", 500, "CARD");
        assert.equal(res.statusCode, 201);
        assert.equal(res.success, true);
        assert.equal(createdLedgers.length, 2);
        assert.equal(createdLedgers[0].type, "SELF");
        assert.equal(createdLedgers[0].direction, "OUT");
        assert.equal(createdLedgers[1].type, "SELF");
        assert.equal(createdLedgers[1].direction, "IN");
        assert.equal(session.commitTransaction.mock.callCount(), 1);
    });
    it("deleteTransactionService deletes transaction and ledger atomically and blocks negative inflow reversal", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        // 1. Blocks SETTLEMENT deletion
        mock.method(Transaction, "findOne", () =>
            mockChain({ id: "TRAN-SET", accountId: "ACC-1", amount: 100, category: "SETTLEMENT" })
        );
        mock.method(Account, "find", () => mockChain([{ id: "ACC-1" }]));
        const settleRes = await deleteTransactionService("USR-1", "TRAN-SET");
        assert.equal(settleRes.statusCode, 400);
        assert.equal(session.abortTransaction.mock.callCount(), 1);
        // 2. Blocks inflow deletion if removing it drives balance negative
        mock.method(Transaction, "findOne", () =>
            mockChain({ id: "TRAN-CR", accountId: "ACC-1", amount: 500, category: "SALARY" })
        );
        mock.method(Ledger, "findOne", () =>
            mockChain({
                id: "LDR-1",
                accountId: "ACC-1",
                transactionId: "TRAN-CR",
                type: "CREDIT",
                direction: "IN",
                amount: 500
            })
        );
        mock.method(BorrowLend, "findOne", () => mockChain(null));
        mock.method(Ledger, "aggregate", () =>
            Object.assign(Promise.resolve([{ balance: 200 }]), { session: () => undefined })
        );
        const negRes = await deleteTransactionService("USR-1", "TRAN-CR");
        assert.equal(negRes.statusCode, 400);
        assert.match(negRes.message, /negative/i);
        // 3. Successfully deletes debit transaction & matching ledger with allowTransactionDelete flag
        mock.method(Transaction, "findOne", () =>
            mockChain({ id: "TRAN-EXP", accountId: "ACC-1", amount: 150, category: "FOOD" })
        );
        mock.method(Ledger, "findOne", () =>
            mockChain({
                id: "LDR-2",
                accountId: "ACC-1",
                transactionId: "TRAN-EXP",
                type: "DEBIT",
                direction: "OUT",
                amount: 150
            })
        );
        let deletedTxnIds;
        let deletedLedgerFilter;
        let deletedLedgerOpts;
        mock.method(Transaction, "deleteMany", (filter) => {
            deletedTxnIds = filter;
            return mockChain({ deletedCount: 1 });
        });
        mock.method(Ledger, "deleteMany", (filter, opts) => {
            deletedLedgerFilter = filter;
            deletedLedgerOpts = opts;
            return mockChain({ deletedCount: 1 });
        });
        mock.method(Ledger, "aggregate", () =>
            Object.assign(Promise.resolve([{ balance: 1000 }]), { session: () => undefined })
        );
        const okRes = await deleteTransactionService("USR-1", "TRAN-EXP");
        assert.equal(okRes.statusCode, 200);
        assert.equal(okRes.success, true);
        assert.equal(okRes.deletedTransactionId, "TRAN-EXP");
        assert.equal(okRes.updatedBalance, 1000);
        assert.deepEqual(deletedTxnIds, { id: { $in: ["TRAN-EXP"] } });
        assert.deepEqual(deletedLedgerFilter, { transactionId: { $in: ["TRAN-EXP"] } });
        assert.equal(deletedLedgerOpts?.["allowTransactionDelete"], true);
    });
});
describe("ledger.services & borrow-lend.services", () => {
    it("getLedgersService rejects unsupported ledger type filter", async () => {
        const res = await getLedgersService("USR-1", { type: "INVALID" });
        assert.equal(res.statusCode, 400);
        assert.equal(res.success, false);
    });
    it("createBorrowLendService validates person name, type, and positive amount", async () => {
        const noName = await createBorrowLendService("USR-1", "  ", "LEND", 100);
        assert.equal(noName.statusCode, 400);
        const badType = await createBorrowLendService("USR-1", "Rahul", "SETTLED", 100);
        assert.equal(badType.statusCode, 400);
        const zeroAmt = await createBorrowLendService("USR-1", "Rahul", "LEND", 0);
        assert.equal(zeroAmt.statusCode, 400);
    });
    it("createBorrowLendService normalizes person name, trims details, and returns updated balance for BORROW", async () => {
        let savedPayload = null;
        mock.method(BorrowLend, "create", async (doc) => {
            savedPayload = doc;
            return {
                ...doc,
                getBalance: async () => ({
                    totalLend: 0,
                    totalBorrow: 100,
                    partialSettled: 0,
                    balance: -100
                })
            };
        });
        const res = await createBorrowLendService(
            "USR-1",
            "  Rahul ",
            "BORROW",
            100,
            "  Dinner split "
        );
        assert.equal(res.statusCode, 201);
        assert.equal(res.success, true);
        assert.equal(savedPayload?.["name"], "rahul");
        assert.equal(savedPayload?.["details"], "Dinner split");
        assert.deepEqual(res.personBalance, {
            totalLend: 0,
            totalBorrow: 100,
            partialSettled: 0,
            balance: -100
        });
    });
    it("createBorrowLendService requires accountId and paymentMethod when type is LEND", async () => {
        const res = await createBorrowLendService("USR-1", "Rahul", "LEND", 100, "Coffee");
        assert.equal(res.statusCode, 400);
        assert.match(res.message, /accountId and paymentMethod/);
    });
    it("createBorrowLendService creates LEND Transaction, DEBIT Ledger, and BorrowLend record atomically", async () => {
        const session = createMockSession();
        mock.method(mongoose, "startSession", async () => session);
        mock.method(Account, "findOne", () =>
            mockChain({ id: "ACC-BANK", userId: "USR-1", source: "BANK ACCOUNT", name: "Bank 1" })
        );
        mock.method(Ledger, "aggregate", () =>
            Object.assign(Promise.resolve([{ balance: 500 }]), { session: () => undefined })
        );
        let createdTxn = null;
        let createdLedger = null;
        let createdBL = null;
        mock.method(Transaction, "create", async (docs) => {
            createdTxn = docs[0];
            return docs;
        });
        mock.method(Ledger, "create", async (docs) => {
            createdLedger = docs[0];
            return docs;
        });
        mock.method(BorrowLend, "create", async (docs) => {
            createdBL = docs[0];
            return [
                {
                    ...docs[0],
                    getBalance: async () => ({
                        totalLend: 100,
                        totalBorrow: 0,
                        partialSettled: 0,
                        balance: 100
                    })
                }
            ];
        });
        const res = await createBorrowLendService(
            "USR-1",
            "Rahul",
            "LEND",
            100,
            "Dinner split",
            "ACC-BANK",
            "UPI"
        );
        assert.equal(res.statusCode, 201);
        assert.equal(res.success, true);
        assert.equal(createdTxn?.["category"], "LEND");
        assert.equal(createdTxn?.["paymentMethod"], "UPI");
        assert.equal(createdLedger?.["type"], "DEBIT");
        assert.equal(createdLedger?.["direction"], "OUT");
        assert.equal(createdBL?.["type"], "LEND");
        assert.equal(createdBL?.["accountId"], "ACC-BANK");
        assert.equal(createdBL?.["transactionId"], createdTxn?.["id"]);
        assert.equal(session.commitTransaction.mock.callCount(), 1);
    });
    it("freeBorrowLendService rejects when balance <= 0 or >= 40, and waives when 0 < balance < 40", async () => {
        mock.method(BorrowLend, "findOne", async () => ({
            getBalance: async () => ({
                totalLend: 10,
                totalBorrow: 50,
                partialSettled: 0,
                balance: -40
            })
        }));
        const owedRes = await freeBorrowLendService("USR-1", "Rahul");
        assert.equal(owedRes.statusCode, 400);
        mock.method(BorrowLend, "findOne", async () => ({
            getBalance: async () => ({
                totalLend: 40,
                totalBorrow: 0,
                partialSettled: 0,
                balance: 40
            })
        }));
        const ge40Res = await freeBorrowLendService("USR-1", "Rahul");
        assert.equal(ge40Res.statusCode, 400);
        let balanceCalls = 0;
        mock.method(BorrowLend, "findOne", async () => ({
            getBalance: async () => {
                balanceCalls += 1;
                return balanceCalls === 1
                    ? { totalLend: 20, totalBorrow: 0, partialSettled: 0, balance: 20 }
                    : { totalLend: 0, totalBorrow: 0, partialSettled: 0, balance: 0 };
            },
            waiveBalance: async () => true
        }));
        const waivedRes = await freeBorrowLendService("USR-1", "Kiran", "Small chai waived");
        assert.equal(waivedRes.statusCode, 200);
        assert.equal(waivedRes.waived, true);
        assert.deepEqual(waivedRes.personBalance, {
            totalLend: 0,
            totalBorrow: 0,
            partialSettled: 0,
            balance: 0
        });
    });
    it("settleBorrowLendService supports partial settlement, rejects over-settlement, and keeps activeRecords clean", async () => {
        mock.method(Account, "findOne", async () => ({
            id: "ACC-BANK",
            userId: "USR-1",
            source: "BANK ACCOUNT",
            getBalance: async () => 1000
        }));
        let capturedAmount;
        let settleCalls = 0;
        mock.method(BorrowLend, "findOne", async () => ({
            getBalance: async () => {
                settleCalls += 1;
                return settleCalls === 1
                    ? { totalLend: 600, totalBorrow: 30, partialSettled: 0, balance: 570 }
                    : { totalLend: 600, totalBorrow: 30, partialSettled: 500, balance: 70 };
            },
            getSettled: async (_acc, _method, _details, amt) => {
                capturedAmount = amt;
                return { settled: true, settlementType: "PARTIAL", settledAmount: amt };
            }
        }));
        // Over-settlement (> ₹570) rejected
        const overRes = await settleBorrowLendService(
            "USR-1",
            "Rahul",
            "ACC-BANK",
            "UPI",
            "Over settle",
            600
        );
        assert.equal(overRes.statusCode, 400);
        assert.match(overRes.message, /cannot exceed/i);
        // Reset counter for valid partial settlement of ₹500 out of ₹570
        settleCalls = 0;
        const partialRes = await settleBorrowLendService(
            "USR-1",
            "Rahul",
            "ACC-BANK",
            "UPI",
            "Partial payment",
            500
        );
        assert.equal(partialRes.statusCode, 200);
        assert.equal(partialRes.settlementType, "PARTIAL");
        assert.equal(partialRes.settledAmount, 500);
        assert.equal(capturedAmount, 500);
        assert.deepEqual(partialRes.personBalance, {
            totalLend: 600,
            totalBorrow: 30,
            partialSettled: 500,
            balance: 70
        });
        // getPersonBalanceService excludes PARTIAL_SETTLED from activeRecords after latest full SETTLED
        const mockRecords = [
            { id: "BL-6", type: "PARTIAL_SETTLED", amount: 500, settlementDirection: "IN" },
            { id: "BL-5", type: "LEND", amount: 500 },
            { id: "BL-4", type: "BORROW", amount: 30 },
            { id: "BL-3", type: "LEND", amount: 100 },
            { id: "BL-2", type: "SETTLED", amount: 300 },
            { id: "BL-1", type: "LEND", amount: 300 }
        ];
        mockRecords[0].getBalance = async () => ({
            totalLend: 600,
            totalBorrow: 30,
            partialSettled: 500,
            balance: 70
        });
        mock.method(BorrowLend, "find", () => mockChain(mockRecords));
        const personRes = await getPersonBalanceService("USR-1", "Rahul");
        assert.equal(personRes.statusCode, 200);
        assert.equal(personRes.records?.length, 6);
        assert.deepEqual(
            personRes.activeRecords?.map((r) => r.id),
            ["BL-5", "BL-4", "BL-3"]
        );
    });
});
