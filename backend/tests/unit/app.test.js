import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import app from "../../src/app.js";
let server;
let baseUrl = "";
const call = async (path, init = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
        method: init.method || "GET",
        headers: init.body !== undefined ? { "Content-Type": "application/json" } : {},
        body: init.body
    });
    const data = await res.json();
    return { status: res.status, headers: res.headers, data };
};
describe("app (no database required)", () => {
    before(async () => {
        process.env.DISABLE_RATE_LIMIT = "true";
        await new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", () => {
                const addr = server.address();
                if (addr && typeof addr !== "string") baseUrl = `http://127.0.0.1:${addr.port}`;
                resolve();
            });
        });
    });
    after(async () => {
        await new Promise((resolve) => server.close(() => resolve()));
    });
    it("serves the health route with security headers and no x-powered-by", async () => {
        const res = await call("/");
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("x-powered-by"), null);
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    });
    it("returns a JSON 404 for unknown routes", async () => {
        const res = await call("/api/v1/nope");
        assert.equal(res.status, 404);
        assert.equal(res.data.success, false);
    });
    it("returns a JSON 400 for malformed JSON bodies", async () => {
        const res = await call("/api/v1/auth/login", { method: "POST", body: "{bad json" });
        assert.equal(res.status, 400);
        assert.equal(res.data.success, false);
    });
    it("rejects non-string fields instead of crashing", async () => {
        const res = await call("/api/v1/auth/register", {
            method: "POST",
            body: JSON.stringify({ name: 123, email: "a@b.com", password: "password123" })
        });
        assert.equal(res.status, 400);
        assert.match(String(res.data.message), /name must be a string/);
    });
    it("rejects object/boolean amounts and over-long text", async () => {
        const obj = await call("/api/v1/auth/login", {
            method: "POST",
            body: JSON.stringify({ email: { $gt: "" }, password: "x" })
        });
        assert.equal(obj.status, 400);
        const amount = await call("/api/v1/transactions", {
            method: "POST",
            body: JSON.stringify({ amount: true })
        });
        assert.equal(amount.status, 400);
        const long = await call("/api/v1/transactions", {
            method: "POST",
            body: JSON.stringify({ details: "x".repeat(501) })
        });
        assert.equal(long.status, 400);
    });
    it("still requires authentication on protected routes", async () => {
        const res = await call("/api/v1/accounts");
        assert.equal(res.status, 401);
    });
});
