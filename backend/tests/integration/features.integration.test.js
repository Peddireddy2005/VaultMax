import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import app from "../../src/app.js";
const MONGODB_TEST_URL =
    process.env.MONGODB_TEST_URL || "mongodb://127.0.0.1:27017/expense_tracker_test?replicaSet=rs0";
let server;
let baseUrl = "";
const api = async (path, options = {}) => {
    const headers = {};
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
    const res = await fetch(`${baseUrl}${path}`, {
        method: options.method || "GET",
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
    });
    if (options.raw) {
        // Read bytes first: fetch's text() silently strips a UTF-8 BOM, which we want to assert on
        const bytes = Buffer.from(await res.arrayBuffer());
        return {
            status: res.status,
            headers: res.headers,
            bytes,
            text: bytes.toString("utf8"),
            data: {}
        };
    }
    return {
        status: res.status,
        headers: res.headers,
        bytes: Buffer.alloc(0),
        text: "",
        data: await res.json()
    };
};
let userCounter = 0;
/** Fresh user + one bank (UPI/CARD) and one cash account, each optionally pre-funded. */
const setupUser = async (bankBalance = 0, cashBalance = 0) => {
    userCounter += 1;
    const email = `user${userCounter}_${Date.now()}@test.com`;
    const reg = await api("/api/v1/auth/register", {
        method: "POST",
        body: { name: `User ${userCounter}`, email, password: "password123" }
    });
    const token = String(reg.data.token);
    const bank = await api("/api/v1/accounts", {
        method: "POST",
        token,
        body: { source: "BANK ACCOUNT", name: "Bank", initialBalance: bankBalance }
    });
    const cash = await api("/api/v1/accounts", {
        method: "POST",
        token,
        body: { source: "CASH", name: "Cash", initialBalance: cashBalance }
    });
    return {
        token,
        email,
        bankId: String(bank.data.account.id),
        cashId: String(cash.data.account.id)
    };
};
const spend = (token, accountId, amount, extra = {}) =>
    api("/api/v1/transactions", {
        method: "POST",
        token,
        body: { accountId, amount, category: "FOOD", paymentMethod: "UPI", ...extra }
    });
const todayIST = () =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
before(async () => {
    process.env.JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || "integration_test_secret";
    process.env.DISABLE_RATE_LIMIT = "true";
    await mongoose.connect(MONGODB_TEST_URL, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();
    // Make sure unique indexes exist before concurrent tests rely on them
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    await new Promise((resolve) => {
        server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (addr && typeof addr !== "string") baseUrl = `http://127.0.0.1:${addr.port}`;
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
describe("bug fixes", () => {
    it("handles fractional money exactly (0.30 - 0.10 - 0.20 === 0, never -0.00)", async () => {
        const u = await setupUser(0.3);
        const first = await spend(u.token, u.bankId, 0.1);
        assert.equal(first.status, 201);
        assert.equal(first.data.updatedBalance, 0.2);
        const second = await spend(u.token, u.bankId, 0.2);
        assert.equal(second.status, 201, "spending exactly the remaining balance must succeed");
        assert.equal(second.data.updatedBalance, 0);
        assert.ok(Object.is(second.data.updatedBalance, 0), "must be +0, not -0 or 5e-17");
        const accounts = await api("/api/v1/accounts", { token: u.token });
        assert.equal(accounts.data.totalBalance, 0);
    });
    it("treats date-only startDate/endDate as whole IST days and rejects impossible dates", async () => {
        const u = await setupUser(1000);
        await spend(u.token, u.bankId, 10);
        const today = todayIST();
        const sameDay = await api(`/api/v1/transactions?startDate=${today}&endDate=${today}`, {
            token: u.token
        });
        assert.equal(sameDay.status, 200);
        assert.equal(sameDay.data.totalCount, 2, "opening balance + expense both happened today");
        const past = await api("/api/v1/transactions?startDate=2020-01-01&endDate=2020-01-31", {
            token: u.token
        });
        assert.equal(past.data.totalCount, 0);
        const impossible = await api("/api/v1/transactions?startDate=2026-02-31", {
            token: u.token
        });
        assert.equal(impossible.status, 400);
    });
    it("validates the transfer category (400, not 500)", async () => {
        const u = await setupUser(500);
        const bad = await api("/api/v1/transactions/transfer", {
            method: "POST",
            token: u.token,
            body: {
                fromAccountId: u.bankId,
                toAccountId: u.cashId,
                amount: 10,
                paymentMethod: "UPI",
                category: "BOGUS"
            }
        });
        assert.equal(bad.status, 400);
        const good = await api("/api/v1/transactions/transfer", {
            method: "POST",
            token: u.token,
            body: {
                fromAccountId: u.bankId,
                toAccountId: u.cashId,
                amount: 10,
                paymentMethod: "UPI",
                category: "CASH WITHDRAWAL"
            }
        });
        assert.equal(good.status, 201);
    });
    it("refuses LEND/SETTLEMENT through generic endpoints (they would be undeletable orphans)", async () => {
        const u = await setupUser(500);
        for (const category of ["SETTLEMENT", "LEND"]) {
            const create = await spend(u.token, u.bankId, 5, { category });
            assert.equal(create.status, 400, `${category} via /transactions`);
            const addFunds = await api(`/api/v1/accounts/${u.bankId}/add-funds`, {
                method: "POST",
                token: u.token,
                body: { amount: 5, category, paymentMethod: "UPI" }
            });
            assert.equal(addFunds.status, 400, `${category} via add-funds`);
        }
    });
    it("never overspends under concurrent requests (exactly one of 10 parallel spends wins)", async () => {
        const u = await setupUser(100);
        const results = await Promise.all(
            Array.from({ length: 10 }, () => spend(u.token, u.bankId, 100))
        );
        const succeeded = results.filter((r) => r.status === 201).length;
        assert.equal(succeeded, 1, "only one spend of the full balance may succeed");
        for (const r of results.filter((r) => r.status !== 201)) {
            assert.ok([400, 409].includes(r.status), `loser should be 400/409, got ${r.status}`);
        }
        const acc = await api(`/api/v1/accounts/${u.bankId}`, { token: u.token });
        assert.equal(acc.data.account.balance, 0);
    });
    it("blocks a settlement payout that the account cannot cover", async () => {
        const u = await setupUser(100);
        await api("/api/v1/borrow-lend", {
            method: "POST",
            token: u.token,
            body: { name: "Priya", type: "BORROW", amount: 500 }
        });
        const settle = await api("/api/v1/borrow-lend/settle", {
            method: "POST",
            token: u.token,
            body: { name: "Priya", accountId: u.bankId, paymentMethod: "UPI" }
        });
        assert.equal(settle.status, 400);
        const acc = await api(`/api/v1/accounts/${u.bankId}`, { token: u.token });
        assert.equal(acc.data.account.balance, 100, "failed settlement must not move money");
    });
    it("treats person names with different spacing/case as the same person", async () => {
        const u = await setupUser(1000);
        await api("/api/v1/borrow-lend", {
            method: "POST",
            token: u.token,
            body: { name: "Rahul   Kumar", type: "BORROW", amount: 50 }
        });
        await api("/api/v1/borrow-lend", {
            method: "POST",
            token: u.token,
            body: { name: " rahul kumar ", type: "BORROW", amount: 25 }
        });
        const balances = await api("/api/v1/borrow-lend/balances", { token: u.token });
        assert.equal(balances.data.balances.length, 1);
        assert.equal(balances.data.balances[0].name, "rahul kumar");
        assert.equal(balances.data.balances[0].totalBorrow, 75);
    });
});
describe("search & filters", () => {
    it("searches details safely (regex characters are literal) and filters by amount", async () => {
        const u = await setupUser(10000);
        await spend(u.token, u.bankId, 120, { details: "Rent (Dec) +utilities" });
        await spend(u.token, u.bankId, 40, { details: "Coffee with Sam" });
        await spend(u.token, u.bankId, 900, { details: "Groceries" });
        const rent = await api(`/api/v1/transactions?q=${encodeURIComponent("rent (dec) +")}`, {
            token: u.token
        });
        assert.equal(rent.status, 200);
        assert.equal(rent.data.totalCount, 1);
        const wildcard = await api(`/api/v1/transactions?q=${encodeURIComponent(".*")}`, {
            token: u.token
        });
        assert.equal(wildcard.data.totalCount, 0, "'.*' must be literal text, not a regex");
        const ranged = await api(
            "/api/v1/transactions?minAmount=100&maxAmount=1000&category=FOOD",
            {
                token: u.token
            }
        );
        assert.equal(ranged.data.totalCount, 2);
        const inverted = await api("/api/v1/transactions?minAmount=500&maxAmount=100", {
            token: u.token
        });
        assert.equal(inverted.status, 400);
        const junk = await api("/api/v1/transactions?minAmount=abc", { token: u.token });
        assert.equal(junk.status, 400);
    });
});
describe("CSV export", () => {
    it("exports filtered transactions as an Excel-safe CSV and isolates users", async () => {
        const u = await setupUser(1000);
        await spend(u.token, u.bankId, 25, { details: '=HYPERLINK("http://evil")' });
        await spend(u.token, u.bankId, 30, { details: 'Lunch, with "friends"', category: "LUNCH" });
        const all = await api("/api/v1/transactions/export", { token: u.token, raw: true });
        assert.equal(all.status, 200);
        assert.match(String(all.headers.get("content-type")), /text\/csv/);
        assert.match(
            String(all.headers.get("content-disposition")),
            /attachment; filename="vaultmax-transactions-all-time\.csv"/
        );
        assert.deepEqual([...all.bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "UTF-8 BOM for Excel");
        const lines = all.text
            .replace(/^\uFEFF/, "")
            .trim()
            .split("\r\n");
        assert.equal(lines.length, 4, "header + opening balance + 2 expenses");
        assert.ok(lines[0].includes("Amount (INR)"));
        assert.ok(all.text.includes("'=HYPERLINK"), "formula must be neutralised");
        assert.ok(
            all.text.includes('"Lunch, with ""friends"""'),
            "commas and quotes must be escaped"
        );
        const lunchOnly = await api("/api/v1/transactions/export?category=LUNCH", {
            token: u.token,
            raw: true
        });
        assert.equal(lunchOnly.text.trim().split("\r\n").length, 2);
        const other = await setupUser(0);
        const theirs = await api("/api/v1/transactions/export", { token: other.token, raw: true });
        assert.equal(
            theirs.text.trim().split("\r\n").length,
            1,
            "other users' data must never leak"
        );
        const unauth = await api("/api/v1/transactions/export", { raw: true });
        assert.equal(unauth.status, 401);
    });
});
describe("edit transaction", () => {
    it("edits note/category of regular entries and protects the books", async () => {
        const u = await setupUser(1000, 500);
        const created = await spend(u.token, u.bankId, 50, { details: "oops" });
        const id = String(created.data.transaction.id);
        const edited = await api(`/api/v1/transactions/${id}`, {
            method: "PATCH",
            token: u.token,
            body: { details: "  Dinner with team ", category: "DINNER" }
        });
        assert.equal(edited.status, 200);
        assert.equal(edited.data.transaction.details, "Dinner with team");
        assert.equal(edited.data.transaction.category, "DINNER");
        assert.equal(edited.data.transaction.amount, 50, "amount is untouched");
        const stillThere = await api(`/api/v1/transactions/${id}`, { token: u.token });
        assert.equal(stillThere.data.transaction.category, "DINNER");
        const empty = await api(`/api/v1/transactions/${id}`, {
            method: "PATCH",
            token: u.token,
            body: {}
        });
        assert.equal(empty.status, 400);
        const badCat = await api(`/api/v1/transactions/${id}`, {
            method: "PATCH",
            token: u.token,
            body: { category: "NOPE" }
        });
        assert.equal(badCat.status, 400);
        for (const category of ["SELF TRANSFER", "LEND", "SETTLEMENT", "SALARY"]) {
            const r = await api(`/api/v1/transactions/${id}`, {
                method: "PATCH",
                token: u.token,
                body: { category }
            });
            assert.equal(r.status, 400, `expense -> ${category} must be refused`);
        }
        // Transfer legs are not editable
        const xfer = await api("/api/v1/transactions/transfer", {
            method: "POST",
            token: u.token,
            body: {
                fromAccountId: u.bankId,
                toAccountId: u.cashId,
                amount: 20,
                paymentMethod: "UPI"
            }
        });
        const legId = String(xfer.data.transactions[0].id);
        const legEdit = await api(`/api/v1/transactions/${legId}`, {
            method: "PATCH",
            token: u.token,
            body: { details: "hacked" }
        });
        assert.equal(legEdit.status, 400);
        // Other users can't see or edit it
        const other = await setupUser(0);
        const foreign = await api(`/api/v1/transactions/${id}`, {
            method: "PATCH",
            token: other.token,
            body: { details: "stolen" }
        });
        assert.equal(foreign.status, 404);
    });
    it("keeps summaries in sync after a re-categorisation", async () => {
        const u = await setupUser(1000);
        const created = await spend(u.token, u.bankId, 80, { category: "FOOD" });
        await api(`/api/v1/transactions/${created.data.transaction.id}`, {
            method: "PATCH",
            token: u.token,
            body: { category: "FUEL" }
        });
        const summary = await api("/api/v1/transactions/summary", { token: u.token });
        const cats = summary.data.summary.categoryWiseSpendings;
        assert.deepEqual(
            cats.map((c) => c.category),
            ["FUEL"]
        );
    });
});
describe("borrow records & accounts cleanup", () => {
    it("deletes a mistaken BORROW but protects LEND, settlements and settled history", async () => {
        const u = await setupUser(1000);
        const b1 = await api("/api/v1/borrow-lend", {
            method: "POST",
            token: u.token,
            body: { name: "Asha", type: "BORROW", amount: 200 }
        });
        const borrowId = String(b1.data.record.id);
        const del = await api(`/api/v1/borrow-lend/${borrowId}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(del.status, 200);
        assert.equal(del.data.personBalance.balance, 0);
        const none = await api("/api/v1/borrow-lend/balances", { token: u.token });
        assert.equal(none.data.balances.length, 0);
        const lend = await api("/api/v1/borrow-lend", {
            method: "POST",
            token: u.token,
            body: {
                name: "Asha",
                type: "LEND",
                amount: 100,
                accountId: u.bankId,
                paymentMethod: "UPI"
            }
        });
        const lendDel = await api(`/api/v1/borrow-lend/${lend.data.record.id}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(lendDel.status, 400, "LEND is removed via its transaction");
        const b2 = await api("/api/v1/borrow-lend", {
            method: "POST",
            token: u.token,
            body: { name: "Ravi", type: "BORROW", amount: 60 }
        });
        await api("/api/v1/borrow-lend/settle", {
            method: "POST",
            token: u.token,
            body: { name: "Ravi", accountId: u.bankId, paymentMethod: "UPI" }
        });
        const afterSettle = await api(`/api/v1/borrow-lend/${b2.data.record.id}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(afterSettle.status, 400, "settled BORROW can't be deleted");
        const records = await api("/api/v1/borrow-lend?name=ravi", { token: u.token });
        const settlement = records.data.records.find((r) => r.type === "SETTLED");
        const settleDel = await api(`/api/v1/borrow-lend/${settlement.id}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(settleDel.status, 400);
        const other = await setupUser(0);
        const foreign = await api(`/api/v1/borrow-lend/${borrowId}`, {
            method: "DELETE",
            token: other.token
        });
        assert.equal(foreign.status, 404);
    });
    it("deletes only unused accounts", async () => {
        const u = await setupUser(300, 0);
        const used = await api(`/api/v1/accounts/${u.bankId}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(used.status, 409);
        const unused = await api(`/api/v1/accounts/${u.cashId}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(unused.status, 200);
        const list = await api("/api/v1/accounts", { token: u.token });
        assert.equal(list.data.accounts.length, 1);
        const other = await setupUser(0, 0);
        const foreign = await api(`/api/v1/accounts/${other.cashId}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(foreign.status, 404);
    });
});
describe("budgets", () => {
    it("tracks overall and per-category budgets with progress and status", async () => {
        const u = await setupUser(100000);
        await spend(u.token, u.bankId, 850, { category: "FOOD" });
        await spend(u.token, u.bankId, 300, { category: "FUEL" });
        const overall = await api("/api/v1/budgets", {
            method: "PUT",
            token: u.token,
            body: { category: "ALL", amount: 1000 }
        });
        assert.equal(overall.status, 200);
        const food = await api("/api/v1/budgets", {
            method: "PUT",
            token: u.token,
            body: { category: "FOOD", amount: 1000 }
        });
        await api("/api/v1/budgets", {
            method: "PUT",
            token: u.token,
            body: { category: "FUEL", amount: 5000 }
        });
        const list = await api("/api/v1/budgets", { token: u.token });
        assert.equal(list.status, 200);
        const budgets = list.data.budgets;
        assert.equal(budgets.length, 3);
        assert.equal(budgets[0].category, "ALL", "overall budget is listed first");
        const all = budgets.find((b) => b.category === "ALL");
        assert.equal(all.spent, 1150);
        assert.equal(all.remaining, -150);
        assert.equal(all.status, "EXCEEDED");
        const f = budgets.find((b) => b.category === "FOOD");
        assert.equal(f.spent, 850);
        assert.equal(f.percentUsed, 85);
        assert.equal(f.status, "WARNING");
        const fuel = budgets.find((b) => b.category === "FUEL");
        assert.equal(fuel.status, "OK");
        // Upsert: same category updates, doesn't duplicate, keeps its id
        const again = await api("/api/v1/budgets", {
            method: "PUT",
            token: u.token,
            body: { category: "FOOD", amount: 2000 }
        });
        assert.equal(again.data.budget.id, food.data.budget.id);
        const relist = await api("/api/v1/budgets", { token: u.token });
        assert.equal(relist.data.budgets.length, 3);
        assert.equal(relist.data.budgets.find((b) => b.category === "FOOD").status, "OK");
        // A month with no spending shows zero progress
        const old = await api("/api/v1/budgets?month=2020-01", { token: u.token });
        assert.equal(
            old.data.budgets.every((b) => b.spent === 0),
            true
        );
        const del = await api(`/api/v1/budgets/${food.data.budget.id}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(del.status, 200);
        const gone = await api(`/api/v1/budgets/${food.data.budget.id}`, {
            method: "DELETE",
            token: u.token
        });
        assert.equal(gone.status, 404);
    });
    it("validates input and isolates users", async () => {
        const u = await setupUser(0);
        const put = (body) => api("/api/v1/budgets", { method: "PUT", token: u.token, body });
        assert.equal(
            (await put({ category: "SALARY", amount: 100 })).status,
            400,
            "income isn't budgetable"
        );
        assert.equal((await put({ category: "SELF TRANSFER", amount: 100 })).status, 400);
        assert.equal((await put({ category: "LEND", amount: 100 })).status, 400);
        assert.equal((await put({ category: "NOPE", amount: 100 })).status, 400);
        assert.equal((await put({ category: "FOOD", amount: 0 })).status, 400);
        assert.equal((await put({ category: "FOOD", amount: -5 })).status, 400);
        assert.equal((await put({ category: "FOOD", amount: 10.999 })).status, 400);
        assert.equal((await put({ category: "FOOD" })).status, 400);
        assert.equal((await api("/api/v1/budgets?month=2026-13", { token: u.token })).status, 400);
        const mine = await put({ category: "FOOD", amount: 100 });
        const other = await setupUser(0);
        assert.equal((await api("/api/v1/budgets", { token: other.token })).data.budgets.length, 0);
        const foreign = await api(`/api/v1/budgets/${mine.data.budget.id}`, {
            method: "DELETE",
            token: other.token
        });
        assert.equal(foreign.status, 404);
        assert.equal((await api("/api/v1/budgets")).status, 401);
    });
});
describe("profile & password", () => {
    it("updates the display name", async () => {
        const u = await setupUser(0);
        const ok = await api("/api/v1/auth/me", {
            method: "PATCH",
            token: u.token,
            body: { name: "  New   Name " }
        });
        assert.equal(ok.status, 200);
        assert.equal(ok.data.user.name, "New Name");
        assert.equal((await api("/api/v1/auth/me", { token: u.token })).data.user.name, "New Name");
        assert.equal(
            (
                await api("/api/v1/auth/me", {
                    method: "PATCH",
                    token: u.token,
                    body: { name: "   " }
                })
            ).status,
            400
        );
    });
    it("changes the password, revokes old sessions and keeps the current device signed in", async () => {
        const u = await setupUser(0);
        const change = (body) =>
            api("/api/v1/auth/change-password", { method: "POST", token: u.token, body });
        const wrong = await change({ currentPassword: "nottheone", newPassword: "newpassword1" });
        assert.equal(wrong.status, 400, "must be 400: a 401 would log the user out in the client");
        assert.equal(
            (await change({ currentPassword: "password123", newPassword: "short" })).status,
            400
        );
        assert.equal(
            (await change({ currentPassword: "password123", newPassword: "password123" })).status,
            400
        );
        assert.equal(
            (await change({ currentPassword: "password123", newPassword: "x".repeat(80) })).status,
            400,
            "bcrypt ignores bytes past 72"
        );
        // Make sure the old token's iat is strictly before the change (iat has 1s resolution)
        await new Promise((r) => setTimeout(r, 1100));
        const ok = await change({ currentPassword: "password123", newPassword: "newpassword1" });
        assert.equal(ok.status, 200);
        const newToken = String(ok.data.token);
        assert.equal(
            (await api("/api/v1/auth/me", { token: u.token })).status,
            401,
            "old token revoked"
        );
        assert.equal(
            (await api("/api/v1/auth/me", { token: newToken })).status,
            200,
            "new token works"
        );
        const oldLogin = await api("/api/v1/auth/login", {
            method: "POST",
            body: { email: u.email, password: "password123" }
        });
        assert.equal(oldLogin.status, 401);
        const newLogin = await api("/api/v1/auth/login", {
            method: "POST",
            body: { email: u.email, password: "newpassword1" }
        });
        assert.equal(newLogin.status, 200);
    });
    it("rejects registration with an over-long (>72 byte) password", async () => {
        const res = await api("/api/v1/auth/register", {
            method: "POST",
            body: { name: "Long", email: `long${Date.now()}@test.com`, password: "p".repeat(80) }
        });
        assert.equal(res.status, 400);
    });
});
