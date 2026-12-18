import { afterEach, describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import Ledger from "../../src/models/ledger.model.js";
import {
    formatISTMonthLabel,
    formatTimeline,
    getISTMonthKey,
    getISTMonthRange
} from "../../src/utils/date.utils.js";
import {
    generateAuthToken,
    getAuthCookieOptions,
    getJwtSecret,
    verifyAuthToken
} from "../../src/utils/auth.utils.js";
import {
    getAccountBalanceWithSession,
    isValidAmount,
    isValidAmountOrZero,
    isPaymentMethodValidForSource
} from "../../src/utils/finance.utils.js";
afterEach(() => {
    mock.restoreAll();
});
describe("date.utils (IST Asia/Kolkata)", () => {
    it("formats timeline in IST as {dd-mm-yyyy, hh:mm:ss} across midnight boundary", () => {
        // 18:45:09 UTC on Dec 1 == 00:15:09 IST on Dec 2
        const utcBeforeMidnight = new Date("2026-12-01T18:45:09.000Z");
        assert.equal(formatTimeline(utcBeforeMidnight), "02-12-2026, 00:15:09");
    });
    it("formats double-digit IST date and 24-hour time values accurately", () => {
        const sample = new Date("2026-12-25T23:59:45.000+05:30");
        assert.equal(formatTimeline(sample), "25-12-2026, 23:59:45");
    });
    it("computes IST month keys, exact IST month boundaries, and month labels", () => {
        // 18:30:00 UTC on Dec 31 == 00:00:00 IST on Jan 1
        const janStartUtc = new Date("2026-12-31T18:30:00.000Z");
        assert.equal(getISTMonthKey(janStartUtc), "2027-01");
        assert.equal(formatISTMonthLabel("2027-01"), "January 2027");
        assert.equal(formatISTMonthLabel("2026-12"), "December 2026");
        const decRange = getISTMonthRange("2026-12");
        assert.ok(decRange);
        assert.equal(decRange.startDate.toISOString(), "2026-11-30T18:30:00.000Z");
        assert.equal(decRange.endDate.toISOString(), "2026-12-31T18:29:59.999Z");
        assert.equal(getISTMonthRange("2026-13"), null);
    });
});
describe("auth.utils", () => {
    it("generates and verifies a valid JWT token", () => {
        const token = generateAuthToken("USR-123");
        assert.equal(typeof token, "string");
        assert.equal(token.split(".").length, 3);
        const decoded = verifyAuthToken(token);
        assert.ok(decoded);
        assert.equal(decoded.id, "USR-123");
    });
    it("returns null for invalid, empty, or tampered tokens", () => {
        const token = generateAuthToken("USR-123");
        const tampered = token.slice(0, -4) + "abcd";
        assert.equal(verifyAuthToken(""), null);
        assert.equal(verifyAuthToken("not-a-jwt"), null);
        assert.equal(verifyAuthToken(tampered), null);
    });
    it("builds secure cookie options matching NODE_ENV", () => {
        const prevEnv = process.env.NODE_ENV;
        try {
            process.env.NODE_ENV = "development";
            const devOpts = getAuthCookieOptions();
            assert.equal(devOpts.httpOnly, true);
            assert.equal(devOpts.sameSite, "strict");
            assert.equal(devOpts.secure, false);
            assert.equal(devOpts.maxAge, 24 * 60 * 60 * 1000);
            process.env.NODE_ENV = "production";
            const prodOpts = getAuthCookieOptions();
            assert.equal(prodOpts.secure, true);
        } finally {
            process.env.NODE_ENV = prevEnv;
        }
    });
});
describe("finance.utils", () => {
    it("enforces paymentMethod compatibility with Account.source", () => {
        assert.equal(isPaymentMethodValidForSource("CASH", "CASH"), true);
        assert.equal(isPaymentMethodValidForSource("UPI", "CASH"), false);
        assert.equal(isPaymentMethodValidForSource("CARD", "CASH"), false);
        assert.equal(isPaymentMethodValidForSource("UPI", "BANK ACCOUNT"), true);
        assert.equal(isPaymentMethodValidForSource("CARD", "BANK ACCOUNT"), true);
        assert.equal(isPaymentMethodValidForSource("CASH", "BANK ACCOUNT"), false);
    });
    it("returns 0 when Ledger.aggregate produces no rows", async () => {
        const aggregateMock = Object.assign(Promise.resolve([]), {
            session: mock.fn()
        });
        mock.method(Ledger, "aggregate", () => aggregateMock);
        const fakeSession = {};
        const balance = await getAccountBalanceWithSession("ACC-1", fakeSession);
        assert.equal(balance, 0);
        assert.equal(aggregateMock.session.mock.callCount(), 1);
    });
    it("returns aggregated balance when Ledger.aggregate returns a result", async () => {
        const aggregateMock = Object.assign(Promise.resolve([{ balance: 4250 }]), {
            session: mock.fn()
        });
        mock.method(Ledger, "aggregate", () => aggregateMock);
        const balance = await getAccountBalanceWithSession("ACC-2");
        assert.equal(balance, 4250);
        assert.equal(aggregateMock.session.mock.callCount(), 0);
    });
});
describe("amount validation", () => {
    it("accepts positive amounts with at most 2 decimals", () => {
        for (const ok of [1, 0.01, 99.99, 1250.5, 100000]) {
            assert.equal(isValidAmount(ok), true, String(ok));
        }
    });
    it("rejects zero, negatives, NaN, Infinity, >2 decimals, huge and non-numbers", () => {
        for (const bad of [
            0,
            -5,
            NaN,
            Infinity,
            0.001,
            10.123,
            1e15,
            "10",
            null,
            undefined,
            true
        ]) {
            assert.equal(isValidAmount(bad), false, String(bad));
        }
    });
    it("isValidAmountOrZero additionally allows exactly 0", () => {
        assert.equal(isValidAmountOrZero(0), true);
        assert.equal(isValidAmountOrZero(-1), false);
        assert.equal(isValidAmountOrZero(12.5), true);
    });
});
describe("jwt secret", () => {
    it("refuses to run in production without JWT_SECRET_KEY", () => {
        const prevSecret = process.env.JWT_SECRET_KEY;
        const prevEnv = process.env.NODE_ENV;
        delete process.env.JWT_SECRET_KEY;
        process.env.NODE_ENV = "production";
        try {
            assert.throws(() => getJwtSecret(), /JWT_SECRET_KEY/);
        } finally {
            if (prevSecret !== undefined) process.env.JWT_SECRET_KEY = prevSecret;
            if (prevEnv === undefined) delete process.env.NODE_ENV;
            else process.env.NODE_ENV = prevEnv;
        }
    });
});
