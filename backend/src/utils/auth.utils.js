import jwt from "jsonwebtoken";
const JWT_EXPIRES_IN = "1d";
const TOKEN_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const DEV_FALLBACK_SECRET = "dev-only-insecure-secret";
/**
 * - Resolve the JWT signing secret from JWT_SECRET_KEY
 * - Production refuses to run without it (no guessable fallback)
 * - Outside production a clearly-named dev secret is used so local runs and tests work
 */
const getJwtSecret = () => {
    const secret = process.env.JWT_SECRET_KEY;
    if (secret) {
        return secret;
    }
    if (process.env.NODE_ENV === "production") {
        throw new Error("JWT_SECRET_KEY must be set in production!");
    }
    return DEV_FALLBACK_SECRET;
};
const generateAuthToken = (id) => {
    return jwt.sign({ id }, getJwtSecret(), { expiresIn: JWT_EXPIRES_IN });
};
const verifyAuthToken = (token) => {
    try {
        const decoded = jwt.verify(token, getJwtSecret());
        if (typeof decoded === "string" || !decoded.id) {
            return null;
        }
        return decoded;
    } catch {
        return null;
    }
};
const getAuthCookieOptions = () => {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: TOKEN_MAX_AGE_MS
    };
};
const MIN_PASSWORD_LENGTH = 8;
// bcrypt only hashes the first 72 bytes; anything longer would be silently ignored
const MAX_PASSWORD_BYTES = 72;
/**
 * - Returns an error message when the password breaks the rules, otherwise null
 */
const getPasswordError = (password) => {
    if (password.length < MIN_PASSWORD_LENGTH) {
        return `Password should contain at least ${MIN_PASSWORD_LENGTH} characters!`;
    }
    if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
        return `Password must be at most ${MAX_PASSWORD_BYTES} bytes long!`;
    }
    return null;
};
export { getPasswordError, getJwtSecret, generateAuthToken, verifyAuthToken, getAuthCookieOptions };
