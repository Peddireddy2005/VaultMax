const IST_TIMEZONE = "Asia/Kolkata";
const istPartsFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
});
const istMonthLabelFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: IST_TIMEZONE,
    month: "long",
    year: "numeric"
});
const getISTDateParts = (date = new Date()) => {
    const parts = istPartsFormatter.formatToParts(date);
    const map = {};
    for (const part of parts) {
        if (part.type !== "literal") {
            map[part.type] = part.value;
        }
    }
    return {
        year: map.year,
        month: map.month,
        day: map.day,
        hours: map.hour,
        minutes: map.minute,
        seconds: map.second
    };
};
/**
 * - Formats a Date in Indian Standard Time (Asia/Kolkata, UTC+05:30)
 * - Output format: {dd-mm-yyyy, hh:mm:ss}
 */
const formatTimeline = (date = new Date()) => {
    const { day, month, year, hours, minutes, seconds } = getISTDateParts(date);
    return `${day}-${month}-${year}, ${hours}:${minutes}:${seconds}`;
};
/**
 * - Returns the current month key in IST as "YYYY-MM" (e.g. "2026-12")
 */
const getISTMonthKey = (date = new Date()) => {
    const { year, month } = getISTDateParts(date);
    return `${year}-${month}`;
};
/**
 * - Parses a "YYYY-MM" month key into exact IST month boundary Dates (start inclusive, end inclusive)
 */
const getISTMonthRange = (monthKey) => {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(monthKey.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const paddedMonth = String(month).padStart(2, "0");
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const paddedNextMonth = String(nextMonth).padStart(2, "0");
    const startDate = new Date(`${year}-${paddedMonth}-01T00:00:00.000+05:30`);
    const nextMonthStart = new Date(`${nextYear}-${paddedNextMonth}-01T00:00:00.000+05:30`);
    const endDate = new Date(nextMonthStart.getTime() - 1);
    return { startDate, endDate };
};
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
/**
 * - Parses a range boundary supplied by an API client
 * - A date-only value ("2026-12-14") is interpreted as that whole calendar day in IST:
 *   start -> 00:00:00.000 IST, end -> 23:59:59.999 IST
 *   (plain `new Date("2026-12-14")` is UTC midnight, which silently dropped the entire end day)
 * - Anything else (a full ISO timestamp) is parsed as-is
 * - Returns null for unparseable / non-existent dates (e.g. 2026-02-31)
 */
const parseISTBoundary = (value, boundary) => {
    const trimmed = value.trim();
    if (DATE_ONLY_PATTERN.test(trimmed)) {
        const time = boundary === "start" ? "00:00:00.000" : "23:59:59.999";
        const parsed = new Date(`${trimmed}T${time}+05:30`);
        if (Number.isNaN(parsed.getTime())) return null;
        // Reject rolled-over dates such as 2026-02-31 -> 2026-03-03
        const { year, month, day } = getISTDateParts(parsed);
        return `${year}-${month}-${day}` === trimmed ? parsed : null;
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};
/**
 * - Formats a "YYYY-MM" month key as a human-readable IST label (e.g. "December 2026")
 */
const formatISTMonthLabel = (monthKey) => {
    const range = getISTMonthRange(monthKey);
    if (!range) return monthKey;
    // Use midday IST on the 1st of the month to prevent any timezone boundary drift
    const midMonth = new Date(`${monthKey}-01T12:00:00.000+05:30`);
    return istMonthLabelFormatter.format(midMonth);
};
export {
    IST_TIMEZONE,
    getISTDateParts,
    formatTimeline,
    getISTMonthKey,
    getISTMonthRange,
    parseISTBoundary,
    formatISTMonthLabel
};
