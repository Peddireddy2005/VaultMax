import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { authMiddleware } from "../../src/middlewares/auth.middlewares.js";
import User from "../../src/models/user.model.js";
import { generateAuthToken } from "../../src/utils/auth.utils.js";
const createMockRes = () => {
    const state = { statusCode: 200, body: null };
    const res = {
        status(code) {
            state.statusCode = code;
            return this;
        },
        json(payload) {
            state.body = payload;
            return this;
        }
    };
    return { res: res, state };
};
afterEach(() => {
    mock.restoreAll();
});
describe("authMiddleware", () => {
    it("returns 401 when token is missing", async () => {
        const req = { headers: {}, cookies: {} };
        const { res, state } = createMockRes();
        const next = mock.fn();
        await authMiddleware(req, res, next);
        assert.equal(state.statusCode, 401);
        assert.deepEqual(state.body, {
            success: false,
            message: "Unauthorized access, token is missing!"
        });
        assert.equal(next.mock.callCount(), 0);
    });
    it("returns 401 when token is invalid", async () => {
        const req = {
            headers: { authorization: "Bearer invalid.token.value" },
            cookies: {}
        };
        const { res, state } = createMockRes();
        const next = mock.fn();
        await authMiddleware(req, res, next);
        assert.equal(state.statusCode, 401);
        assert.deepEqual(state.body, {
            success: false,
            message: "Unauthorized access, invalid or expired token!"
        });
    });
    it("returns 401 when user does not exist in database", async () => {
        const token = generateAuthToken("USR-missing");
        mock.method(User, "findOne", async () => null);
        const req = {
            headers: {},
            cookies: { token }
        };
        const { res, state } = createMockRes();
        const next = mock.fn();
        await authMiddleware(req, res, next);
        assert.equal(state.statusCode, 401);
        assert.deepEqual(state.body, {
            success: false,
            message: "Unauthorized access, user not found!"
        });
    });
    it("attaches req.user and calls next() for valid Bearer token", async () => {
        const token = generateAuthToken("USR-1");
        mock.method(User, "findOne", async () => ({
            id: "USR-1",
            name: "Eswar",
            email: "eswar@example.com"
        }));
        const req = {
            headers: { authorization: `Bearer ${token}` },
            cookies: {}
        };
        const { res } = createMockRes();
        const next = mock.fn();
        await authMiddleware(req, res, next);
        assert.equal(next.mock.callCount(), 1);
        assert.deepEqual(req.user, {
            id: "USR-1",
            name: "Eswar",
            email: "eswar@example.com"
        });
    });
});
