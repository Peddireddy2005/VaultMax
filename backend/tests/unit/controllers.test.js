import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import {
    getMeController,
    loginController,
    logoutController,
    registerController
} from "../../src/controllers/auth.controllers.js";
import {
    addFundsController,
    createAccountController
} from "../../src/controllers/account.controllers.js";
import {
    createTransactionController,
    deleteTransactionController,
    transferController
} from "../../src/controllers/transaction.controllers.js";
import { getAccountLedgersController } from "../../src/controllers/ledger.controllers.js";
import {
    createBorrowLendController,
    freeBorrowLendController,
    settleBorrowLendController
} from "../../src/controllers/borrow-lend.controllers.js";
import User from "../../src/models/user.model.js";
const createMockRes = () => {
    const state = {
        statusCode: 200,
        body: null,
        cookies: {},
        clearedCookies: []
    };
    const res = {
        status(code) {
            state.statusCode = code;
            return this;
        },
        json(payload) {
            state.body = payload;
            return this;
        },
        cookie(name, value) {
            state.cookies[name] = value;
            return this;
        },
        clearCookie(name) {
            state.clearedCookies.push(name);
            return this;
        }
    };
    return { res: res, state };
};
afterEach(() => {
    mock.restoreAll();
});
describe("auth.controllers", () => {
    it("registerController returns 400 when required fields are missing", async () => {
        const req = { body: { email: "a@b.com" } };
        const { res, state } = createMockRes();
        await registerController(req, res);
        assert.equal(state.statusCode, 400);
        assert.deepEqual(state.body, {
            success: false,
            message: "Name, Email, Password is required!"
        });
    });
    it("registerController sets token cookie and returns 201 on success", async () => {
        mock.method(User, "findOne", async () => null);
        mock.method(User, "create", async () => ({}));
        const req = {
            body: { name: "Eswar", email: "eswar@example.com", password: "password123" }
        };
        const { res, state } = createMockRes();
        await registerController(req, res);
        assert.equal(state.statusCode, 201);
        assert.ok(state.cookies.token);
        const body = state.body;
        assert.equal(body.success, true);
        assert.equal(body.user.email, "eswar@example.com");
        assert.ok(body.token);
    });
    it("loginController returns 400 when email or password is missing", async () => {
        const req = { body: { email: "eswar@example.com" } };
        const { res, state } = createMockRes();
        await loginController(req, res);
        assert.equal(state.statusCode, 400);
        assert.deepEqual(state.body, {
            success: false,
            message: "Email, Password are required!"
        });
    });
    it("logoutController clears token cookie and returns 200", async () => {
        const req = {};
        const { res, state } = createMockRes();
        await logoutController(req, res);
        assert.equal(state.statusCode, 200);
        assert.deepEqual(state.clearedCookies, ["token"]);
        assert.deepEqual(state.body, {
            success: true,
            message: "User Logout Successfully!"
        });
    });
    it("getMeController returns 401 when req.user is missing", async () => {
        const req = {};
        const { res, state } = createMockRes();
        await getMeController(req, res);
        assert.equal(state.statusCode, 401);
    });
});
describe("domain controllers validation guards", () => {
    it("createAccountController enforces auth and required body fields", async () => {
        const unauthReq = { body: {} };
        const unauth = createMockRes();
        await createAccountController(unauthReq, unauth.res);
        assert.equal(unauth.state.statusCode, 401);
        const badReq = {
            user: { id: "USR-1", name: "A", email: "a@b.com" },
            body: { source: "CASH" }
        };
        const bad = createMockRes();
        await createAccountController(badReq, bad.res);
        assert.equal(bad.state.statusCode, 400);
    });
    it("addFundsController returns 400 when amount is missing", async () => {
        const req = {
            user: { id: "USR-1", name: "A", email: "a@b.com" },
            params: { accountId: "ACC-1" },
            body: {}
        };
        const { res, state } = createMockRes();
        await addFundsController(req, res);
        assert.equal(state.statusCode, 400);
    });
    it("createTransactionController and transferController return 400 on missing params", async () => {
        const user = { id: "USR-1", name: "A", email: "a@b.com" };
        const txnReq = { user, body: { accountId: "ACC-1" } };
        const txnRes = createMockRes();
        await createTransactionController(txnReq, txnRes.res);
        assert.equal(txnRes.state.statusCode, 400);
        const delReq = { user, params: {} };
        const delRes = createMockRes();
        await deleteTransactionController(delReq, delRes.res);
        assert.equal(delRes.state.statusCode, 400);
        const xferReq = { user, body: { fromAccountId: "ACC-1" } };
        const xferRes = createMockRes();
        await transferController(xferReq, xferRes.res);
        assert.equal(xferRes.state.statusCode, 400);
    });
    it("getAccountLedgersController returns 400 when accountId param is empty", async () => {
        const req = {
            user: { id: "USR-1", name: "A", email: "a@b.com" },
            params: {},
            query: {}
        };
        const { res, state } = createMockRes();
        await getAccountLedgersController(req, res);
        assert.equal(state.statusCode, 400);
    });
    it("createBorrowLendController, settleBorrowLendController, and freeBorrowLendController validate required fields", async () => {
        const user = { id: "USR-1", name: "A", email: "a@b.com" };
        const blReq = { user, body: { name: "Rahul" } };
        const blRes = createMockRes();
        await createBorrowLendController(blReq, blRes.res);
        assert.equal(blRes.state.statusCode, 400);
        const settleReq = { user, body: { name: "Rahul" } };
        const settleRes = createMockRes();
        await settleBorrowLendController(settleReq, settleRes.res);
        assert.equal(settleRes.state.statusCode, 400);
        const freeReq = { user, body: {} };
        const freeRes = createMockRes();
        await freeBorrowLendController(freeReq, freeRes.res);
        assert.equal(freeRes.state.statusCode, 400);
    });
});
