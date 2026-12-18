/**
 * Body fields that must be plain strings when present, with a max length.
 * Without this, a payload like {"name": 123} or {"details": {"$gt": ""}} would reach
 * services that call .trim() on it and crash with an opaque 500.
 */
const STRING_FIELD_LIMITS = {
    name: 100,
    email: 254,
    password: 128,
    currentPassword: 128,
    newPassword: 128,
    details: 500,
    accountId: 100,
    fromAccountId: 100,
    toAccountId: 100,
    category: 50,
    paymentMethod: 20,
    type: 20,
    source: 20
};
/** Numeric body fields: accept a number or a numeric string only (never booleans, arrays or objects). */
const NUMERIC_FIELDS = ["amount", "initialBalance"];
const validateBodyTypes = (req, res, next) => {
    const body = req.body;
    if (body === undefined || body === null) {
        return next();
    }
    if (typeof body !== "object" || Array.isArray(body)) {
        return res.status(400).json({
            success: false,
            message: "Request body must be a JSON object!"
        });
    }
    for (const [field, maxLength] of Object.entries(STRING_FIELD_LIMITS)) {
        const value = body[field];
        if (value === undefined || value === null) continue;
        if (typeof value !== "string") {
            return res.status(400).json({
                success: false,
                message: `${field} must be a string!`
            });
        }
        if (value.length > maxLength) {
            return res.status(400).json({
                success: false,
                message: `${field} must be at most ${maxLength} characters!`
            });
        }
    }
    for (const field of NUMERIC_FIELDS) {
        const value = body[field];
        if (value === undefined || value === null) continue;
        if (typeof value !== "number" && typeof value !== "string") {
            return res.status(400).json({
                success: false,
                message: `${field} must be a number!`
            });
        }
    }
    return next();
};
export { validateBodyTypes };
