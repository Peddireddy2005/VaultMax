import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../../src/app.js";
import Ledger from "../../src/models/ledger.model.js";
const MONGODB_TEST_URL =
    process.env.MONGODB_TEST_URL || "mongodb://127.0.0.1:27017/expense_tracker_test?replicaSet=rs0";
let server;
let baseUrl = "";
const apiRequest = async (path, options = {}) => {
    const headers = {};
    if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
    }
    if (options.token) {
        headers["Authorization"] = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}${path}`, {
        method: options.method || "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json();
    return { status: res.status, headers: res.headers, data };
};
before(async () => {
    process.env.JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || "integration_test_secret";
    process.env.DISABLE_RATE_LIMIT = "true";
    await mongoose.connect(MONGODB_TEST_URL, {
        serverSelectionTimeoutMS: 5000
    });
    await mongoose.connection.dropDatabase();
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (addr && typeof addr !== "string") {
                baseUrl = `http://127.0.0.1:${addr.port}`;
            }
            resolve();
        });
    });
});
after(async () => {
    if (mongoose.connection.readyState === 1) {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
    if (server) {
        await new Promise((resolve, reject) => {
            server.close((err) => (err ? reject(err) : resolve()));
        });
    }
});
describe("Expense Tracker Backend Integration", () => {
    let token = "";
    let bank1Id = "";
    let bank2Id = "";
    let cashId = "";
    let sampleTxnId = "";
    it("handles health check, auth register, duplicate rejection, login, and profile", async () => {
        const health = await apiRequest("/");
        assert.equal(health.status, 200);
        const reg = await apiRequest("/api/v1/auth/register", {
            method: "POST",
            body: { name: "Eswar", email: "eswar@test.com", password: "password123" }
        });
        assert.equal(reg.status, 201);
        assert.equal(reg.data.success, true);
        assert.ok(typeof reg.data.token === "string");
        assert.ok(reg.headers.get("set-cookie")?.includes("token="));
        const dup = await apiRequest("/api/v1/auth/register", {
            method: "POST",
            body: { name: "Eswar", email: "eswar@test.com", password: "password123" }
        });
        assert.equal(dup.status, 409);
        const unauthMe = await apiRequest("/api/v1/auth/me");
        assert.equal(unauthMe.status, 401);
        const login = await apiRequest("/api/v1/auth/login", {
            method: "POST",
            body: { email: "ESWAR@test.com", password: "password123" }
        });
        assert.equal(login.status, 200);
        token = String(login.data.token);
        const me = await apiRequest("/api/v1/auth/me", { token });
        assert.equal(me.status, 200);
        assert.equal(me.data.user.email, "eswar@test.com");
    });
    it("creates Cash and Bank sources, prevents duplicates, and funds accounts", async () => {
        const b1 = await apiRequest("/api/v1/accounts", {
            method: "POST",
            token,
            body: { source: "BANK ACCOUNT", name: "Bank 1", initialBalance: 5000 }
        });
        assert.equal(b1.status, 201);
        bank1Id = b1.data.account.id;
        const b2 = await apiRequest("/api/v1/accounts", {
            method: "POST",
            token,
            body: { source: "BANK ACCOUNT", name: "Bank 2", initialBalance: 2000 }
        });
        assert.equal(b2.status, 201);
        bank2Id = b2.data.account.id;
        const cash = await apiRequest("/api/v1/accounts", {
            method: "POST",
            token,
            body: { source: "CASH", name: "Cash", initialBalance: 1000 }
        });
        assert.equal(cash.status, 201);
        cashId = cash.data.account.id;
        const dupAcc = await apiRequest("/api/v1/accounts", {
            method: "POST",
            token,
            body: { source: "CASH", name: "cash" }
        });
        assert.equal(dupAcc.status, 409);
        const addFunds = await apiRequest(`/api/v1/accounts/${bank1Id}/add-funds`, {
            method: "POST",
            token,
            body: { amount: 1500, category: "MONEY RECEIVED", paymentMethod: "UPI" }
        });
        assert.equal(addFunds.status, 200);
        assert.equal(addFunds.data.account.balance, 6500);
        const rename = await apiRequest(`/api/v1/accounts/${bank2Id}`, {
            method: "PATCH",
            token,
            body: { name: "Savings Bank" }
        });
        assert.equal(rename.status, 200);
        assert.equal(rename.data.account.name, "Savings Bank");
    });
    it("enforces paymentMethod rules, overdraft rollback, and neutral SELF transfers", async () => {
        // Invalid method for source
        const badMethod = await apiRequest("/api/v1/transactions", {
            method: "POST",
            token,
            body: {
                accountId: cashId,
                amount: 100,
                category: "FOOD",
                paymentMethod: "UPI"
            }
        });
        assert.equal(badMethod.status, 400);
        // Bank 1 UPI Expense (-250 => 6250)
        const exp1 = await apiRequest("/api/v1/transactions", {
            method: "POST",
            token,
            body: {
                accountId: bank1Id,
                amount: 250,
                category: "LUNCH",
                paymentMethod: "UPI",
                details: "Lunch"
            }
        });
        assert.equal(exp1.status, 201);
        assert.equal(exp1.data.updatedBalance, 6250);
        sampleTxnId = exp1.data.transaction.id;
        // Cash Expense (-120 => 880)
        const exp2 = await apiRequest("/api/v1/transactions", {
            method: "POST",
            token,
            body: {
                accountId: cashId,
                amount: 120,
                category: "GROCERIES",
                paymentMethod: "CASH"
            }
        });
        assert.equal(exp2.status, 201);
        assert.equal(exp2.data.updatedBalance, 880);
        // Salary Credit (+10000 => 16250)
        const inc = await apiRequest("/api/v1/transactions", {
            method: "POST",
            token,
            body: {
                accountId: bank1Id,
                amount: 10000,
                category: "SALARY",
                paymentMethod: "UPI"
            }
        });
        assert.equal(inc.status, 201);
        assert.equal(inc.data.updatedBalance, 16250);
        // Overdraft rejected & rolled back
        const overdraft = await apiRequest("/api/v1/transactions", {
            method: "POST",
            token,
            body: {
                accountId: cashId,
                amount: 999999,
                category: "FOOD",
                paymentMethod: "CASH"
            }
        });
        assert.equal(overdraft.status, 400);
        // Cash Withdrawal 500 (Bank 1 -> Cash) must be recorded as SELF, not CREDIT/DEBIT
        const xfer = await apiRequest("/api/v1/transactions/transfer", {
            method: "POST",
            token,
            body: {
                fromAccountId: bank1Id,
                toAccountId: cashId,
                amount: 500,
                paymentMethod: "CARD",
                category: "CASH WITHDRAWAL"
            }
        });
        assert.equal(xfer.status, 201);
        assert.equal(xfer.data.fromAccount.balance, 15750);
        assert.equal(xfer.data.toAccount.balance, 1380);
        // Verify summary excludes SELF 500 from totalCredit & totalDebit
        const summary = await apiRequest("/api/v1/transactions/summary", { token });
        assert.equal(summary.status, 200);
        const sum = summary.data.summary;
        assert.equal(sum.totalCredit, 19500);
        assert.equal(sum.totalDebit, 370);
        assert.equal(sum.totalSpendings, 370);
        assert.equal(sum.totalIncome, 19500);
        assert.equal(sum.totalSavings, 19130);
        // Verify Ledgers API exposes SELF entries & excludes them from totalCredit/totalDebit
        const ledgers = await apiRequest("/api/v1/ledgers?type=SELF", { token });
        assert.equal(ledgers.status, 200);
        assert.equal(ledgers.data.ledgers.length, 2);
        const totals = ledgers.data.totals;
        assert.equal(totals.totalCredit, 0);
        assert.equal(totals.totalDebit, 0);
        assert.equal(totals.totalSelf, 1000);
        // Verify transaction detail lookup & DELETE removes both Transaction and Ledger
        const tempFoodTxn = await apiRequest("/api/v1/transactions", {
            method: "POST",
            token,
            body: {
                accountId: cashId,
                amount: 100,
                category: "FOOD",
                paymentMethod: "CASH",
                details: "Accidental entry"
            }
        });
        assert.equal(tempFoodTxn.status, 201);
        const tempTxnId = tempFoodTxn.data.transaction.id;
        assert.equal(tempFoodTxn.data.updatedBalance, 1280);
        const deleteRes = await apiRequest(`/api/v1/transactions/${tempTxnId}`, {
            method: "DELETE",
            token
        });
        assert.equal(deleteRes.status, 200);
        assert.equal(deleteRes.data.deletedTransactionId, tempTxnId);
        assert.equal(deleteRes.data.updatedBalance, 1380);
        const deletedLookup = await apiRequest(`/api/v1/transactions/${tempTxnId}`, { token });
        assert.equal(deletedLookup.status, 404);
        const txnDetail = await apiRequest(`/api/v1/transactions/${sampleTxnId}`, { token });
        assert.equal(txnDetail.status, 200);
        // Verify monthly-history endpoint returns current IST month report
        const monthlyHistory = await apiRequest("/api/v1/transactions/monthly-history", { token });
        assert.equal(monthlyHistory.status, 200);
        const months = monthlyHistory.data.months;
        assert.ok(months.length >= 1);
        assert.equal(months[0].month, monthlyHistory.data.currentMonth);
        assert.equal(months[0].totalSpendings, 370);
        assert.equal(months[0].totalIncome, 19500);
        assert.equal(months[0].totalSavings, 19130);
        assert.ok(months[0].categoryWiseSpendings.length >= 2);
        assert.ok(months[0].paymentMethodWiseSpendings.length >= 2);
        // Verify Ledger immutability hook
        await assert.rejects(() => Ledger.deleteOne({ accountId: bank1Id }), /Immutable/);
    });
    it("tracks LEND/BORROW history, settles via ACID transaction, and aggregates post-settlement", async () => {
        // LEND requires accountId & paymentMethod
        const lendMissingAcc = await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: { name: "Rahul", type: "LEND", amount: 100 }
        });
        assert.equal(lendMissingAcc.status, 400);
        const r1 = await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: {
                name: "Rahul",
                type: "LEND",
                amount: 100,
                details: "Dinner split",
                accountId: bank1Id,
                paymentMethod: "UPI"
            }
        });
        assert.equal(r1.status, 201);
        assert.equal(r1.data.updatedAccountBalance, 15650);
        assert.ok(typeof r1.data.transactionId === "string");
        const r2 = await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: {
                name: "Rahul",
                type: "LEND",
                amount: 50,
                details: "Coffee",
                accountId: bank1Id,
                paymentMethod: "UPI"
            }
        });
        assert.equal(r2.status, 201);
        assert.equal(r2.data.updatedAccountBalance, 15600);
        const r3 = await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: { name: "Rahul", type: "BORROW", amount: 30, details: "Cab fare" }
        });
        assert.equal(r3.status, 201);
        assert.equal(r3.data.record.details, "Cab fare");
        assert.deepEqual(r3.data.personBalance, {
            totalLend: 150,
            totalBorrow: 30,
            partialSettled: 0,
            balance: 120
        });
        await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: {
                name: "Priya",
                type: "LEND",
                amount: 200,
                accountId: bank1Id,
                paymentMethod: "UPI"
            }
        });
        // Bank 1 was 15750 - 100 - 50 - 200 = 15400; settle Rahul (+120 CREDIT => 15520)
        const settle = await apiRequest("/api/v1/borrow-lend/settle", {
            method: "POST",
            token,
            body: {
                name: "rahul",
                accountId: bank1Id,
                paymentMethod: "UPI",
                details: "Settled Rahul"
            }
        });
        assert.equal(settle.status, 200);
        assert.equal(settle.data.settled, true);
        assert.equal(settle.data.settlementType, "FULL");
        assert.equal(settle.data.settledAmount, 120);
        assert.deepEqual(settle.data.personBalance, {
            totalLend: 0,
            totalBorrow: 0,
            partialSettled: 0,
            balance: 0
        });
        const bank1After = await apiRequest(`/api/v1/accounts/${bank1Id}`, { token });
        assert.equal(bank1After.data.account.balance, 15520);
        // Post-settlement entries for Rahul: 2 BORROW (40 + 60) and 1 LEND (25)
        await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: { name: "Rahul", type: "BORROW", amount: 40 }
        });
        await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: { name: "Rahul", type: "BORROW", amount: 60 }
        });
        await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: {
                name: "Rahul",
                type: "LEND",
                amount: 25,
                accountId: cashId,
                paymentMethod: "CASH"
            }
        });
        const rahulAfter = await apiRequest("/api/v1/borrow-lend/balances/rahul", { token });
        assert.equal(rahulAfter.status, 200);
        assert.deepEqual(rahulAfter.data.balance, {
            totalLend: 25,
            totalBorrow: 100,
            partialSettled: 0,
            balance: -75
        });
        // Full record history preserved (2 lend + 1 borrow + 1 settled + 2 borrow + 1 lend = 7)
        assert.equal(rahulAfter.data.records.length, 7);
        // Active cycle after latest full settlement (2 borrow + 1 lend = 3)
        assert.equal(rahulAfter.data.activeRecords.length, 3);
        // Partial settlement test on Rahul (we owe 75 -> partially pay 50 from Bank 1 => -25 left)
        const partialRahul = await apiRequest("/api/v1/borrow-lend/settle", {
            method: "POST",
            token,
            body: {
                name: "Rahul",
                accountId: bank1Id,
                paymentMethod: "UPI",
                amount: 50,
                details: "Partial repayment to Rahul"
            }
        });
        assert.equal(partialRahul.status, 200);
        assert.equal(partialRahul.data.settlementType, "PARTIAL");
        assert.equal(partialRahul.data.settledAmount, 50);
        assert.deepEqual(partialRahul.data.personBalance, {
            totalLend: 25,
            totalBorrow: 100,
            partialSettled: -50,
            balance: -25
        });
        // activeRecords excludes PARTIAL_SETTLED so post-settlement lend/borrow items remain intact
        const rahulPostPartial = await apiRequest("/api/v1/borrow-lend/balances/rahul", { token });
        assert.equal(rahulPostPartial.data.activeRecords.length, 3);
        // Bank 1 was 15520 -> -50 DEBIT partial settle => 15470
        const bank1AfterPartial = await apiRequest(`/api/v1/accounts/${bank1Id}`, { token });
        assert.equal(bank1AfterPartial.data.account.balance, 15470);
        // Priya remains untouched at +200; overall: lend 225, borrow 100, partialSettled -50, net 175
        const allBalances = await apiRequest("/api/v1/borrow-lend/balances", { token });
        assert.equal(allBalances.status, 200);
        assert.deepEqual(allBalances.data.overall, {
            totalLend: 225,
            totalBorrow: 100,
            partialSettled: -50,
            balance: 175
        });
        // Free / Waive (< ₹40) eligibility checks and account non-credit check
        const freeBlockedNeg = await apiRequest("/api/v1/borrow-lend/free", {
            method: "POST",
            token,
            body: { name: "Rahul" }
        });
        assert.equal(freeBlockedNeg.status, 400);
        const freeBlockedHigh = await apiRequest("/api/v1/borrow-lend/free", {
            method: "POST",
            token,
            body: { name: "Priya" }
        });
        assert.equal(freeBlockedHigh.status, 400);
        // Lend ₹20 CASH to Kiran (Cash was 1380 - 25 = 1355 -> becomes 1335)
        const kiranLend = await apiRequest("/api/v1/borrow-lend", {
            method: "POST",
            token,
            body: {
                name: "Kiran",
                type: "LEND",
                amount: 20,
                details: "Chai",
                accountId: cashId,
                paymentMethod: "CASH"
            }
        });
        assert.equal(kiranLend.status, 201);
        assert.equal(kiranLend.data.updatedAccountBalance, 1335);
        const freeKiran = await apiRequest("/api/v1/borrow-lend/free", {
            method: "POST",
            token,
            body: { name: "Kiran", details: "Redeemed chai amount" }
        });
        assert.equal(freeKiran.status, 200);
        assert.equal(freeKiran.data.waived, true);
        assert.deepEqual(freeKiran.data.personBalance, {
            totalLend: 0,
            totalBorrow: 0,
            partialSettled: 0,
            balance: 0
        });
        // Cash balance must stay 1335 (nothing credited to account)
        const cashAfterFree = await apiRequest(`/api/v1/accounts/${cashId}`, { token });
        assert.equal(cashAfterFree.data.account.balance, 1335);
    });
});
