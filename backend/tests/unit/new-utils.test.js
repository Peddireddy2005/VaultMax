import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildCsv, escapeCsvCell } from "../../src/utils/csv.utils.js";
import { parseISTBoundary } from "../../src/utils/date.utils.js";
import { getPasswordError } from "../../src/utils/auth.utils.js";
import {
    BUDGET_CATEGORIES,
    normalizePersonName,
    roundMoney
} from "../../src/utils/finance.utils.js";
describe("roundMoney", () => {
    it("removes floating point drift and negative zero", () => {
        assert.equal(0.3 - 0.1, 0.19999999999999998, "documents the underlying JS behaviour");
        assert.equal(roundMoney(0.3 - 0.1), 0.2);
        assert.equal(roundMoney(0.1 + 0.2), 0.3);
        assert.ok(Object.is(roundMoney(-5.551115123125783e-17), 0));
        assert.equal(roundMoney(1234.5), 1234.5);
        assert.equal(roundMoney(-7.25), -7.25);
    });
});
describe("normalizePersonName", () => {
    it("trims, collapses inner whitespace and lowercases", () => {
        assert.equal(normalizePersonName("  Rahul   KUMAR \t"), "rahul kumar");
        assert.equal(normalizePersonName("   "), "");
    });
});
describe("parseISTBoundary", () => {
    it("maps date-only values to the start/end of that IST day", () => {
        assert.equal(
            parseISTBoundary("2026-12-14", "start")?.toISOString(),
            "2026-12-13T18:30:00.000Z"
        );
        assert.equal(
            parseISTBoundary("2026-12-14", "end")?.toISOString(),
            "2026-12-14T18:29:59.999Z"
        );
    });
    it("passes full timestamps through and rejects invalid or rolled-over dates", () => {
        assert.equal(
            parseISTBoundary("2026-12-14T10:00:00.000Z", "end")?.toISOString(),
            "2026-12-14T10:00:00.000Z"
        );
        assert.equal(parseISTBoundary("2026-02-31", "start"), null);
        assert.equal(parseISTBoundary("2026-13-01", "start"), null);
        assert.equal(parseISTBoundary("not a date", "end"), null);
    });
});
describe("csv helpers", () => {
    it("quotes special characters and neutralises spreadsheet formulas in text only", () => {
        assert.equal(escapeCsvCell('a,"b"'), '"a,""b"""');
        assert.equal(escapeCsvCell("=1+1"), "'=1+1");
        assert.equal(escapeCsvCell("@cmd"), "'@cmd");
        assert.equal(escapeCsvCell(-50), "-50", "numbers stay numeric");
        assert.equal(escapeCsvCell(null), "");
    });
    it("builds a BOM-prefixed CRLF document", () => {
        const csv = buildCsv(["a", "b"], [[1, "x"]]);
        assert.equal(csv, "\uFEFFa,b\r\n1,x\r\n");
    });
});
describe("password rules", () => {
    it("enforces 8 chars minimum and the 72 byte bcrypt maximum", () => {
        assert.ok(getPasswordError("short"));
        assert.equal(getPasswordError("longenough"), null);
        assert.ok(getPasswordError("p".repeat(73)));
        assert.ok(getPasswordError("é".repeat(40)), "40 chars but 80 bytes");
    });
});
describe("budget categories", () => {
    it("only allows real spending", () => {
        for (const c of [
            "SALARY",
            "MONEY RECEIVED",
            "SELF TRANSFER",
            "CASH WITHDRAWAL",
            "LEND",
            "SETTLEMENT"
        ]) {
            assert.ok(!BUDGET_CATEGORIES.includes(c), c);
        }
        assert.ok(BUDGET_CATEGORIES.includes("FOOD"));
    });
});
