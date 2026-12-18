/**
 * Minimal, dependency-free CSV helpers for exporting transactions.
 */
// Spreadsheet apps execute cells that start with these characters as formulas (CSV injection)
const FORMULA_TRIGGERS = ["=", "+", "-", "@", "\t", "\r"];
/**
 * - Quote a cell when it contains a comma, quote or newline (doubling inner quotes)
 * - Neutralise spreadsheet formulas in TEXT cells by prefixing a single quote
 *   (numbers are written as-is, so a legitimate negative amount stays numeric)
 */
const escapeCsvCell = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
    let text = value;
    if (text.length > 0 && FORMULA_TRIGGERS.includes(text[0])) {
        text = `'${text}`;
    }
    if (/[",\r\n]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
};
/**
 * - Build a CSV document (CRLF line endings, UTF-8 BOM so Excel detects ₹ and accents correctly)
 */
const buildCsv = (header, rows) => {
    const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(","));
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
};
export { escapeCsvCell, buildCsv };
