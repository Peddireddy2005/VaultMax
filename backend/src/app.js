import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.routes.js";
import accountRoutes from "./routes/account.routes.js";
import transactionRoutes from "./routes/transaction.routes.js";
import ledgerRoutes from "./routes/ledger.routes.js";
import borrowLendRoutes from "./routes/borrow-lend.routes.js";
import budgetRoutes from "./routes/budget.routes.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middlewares.js";
import { validateBodyTypes } from "./middlewares/validate.middlewares.js";
const app = express();
// Hosted behind a reverse proxy (Render etc.) — needed for correct client IPs in rate limiting
app.set("trust proxy", 1);
app.use(helmet());
/**
 * CORS_ORIGIN: comma-separated list of allowed origins (e.g. "https://my-app.vercel.app").
 * Unset → any origin is allowed (fine for the Bearer-token frontend), without credentials.
 */
const allowedOrigins = (process.env.CORS_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
app.use(
    cors(
        allowedOrigins.length > 0 ? { origin: allowedOrigins, credentials: true } : { origin: "*" }
    )
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
// Brute-force protection for credential endpoints; disabled under test so suites can log in freely
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT === "true",
    message: { success: false, message: "Too many attempts, please try again later!" }
});
const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === "test" || process.env.DISABLE_RATE_LIMIT === "true",
    message: { success: false, message: "Too many requests, please slow down!" }
});
app.get("/", (_req, res) => {
    return res.status(200).json({
        message: "Expense Tracker Backend is Live",
        pingdate: new Date(Date.now())
    });
});
app.use("/api/v1", apiLimiter, validateBodyTypes);
app.use("/api/v1/auth/login", authLimiter);
app.use("/api/v1/auth/register", authLimiter);
app.use("/api/v1/auth/change-password", authLimiter);
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/accounts", accountRoutes);
app.use("/api/v1/transactions", transactionRoutes);
app.use("/api/v1/ledgers", ledgerRoutes);
app.use("/api/v1/borrow-lend", borrowLendRoutes);
app.use("/api/v1/budgets", budgetRoutes);
app.use(notFoundHandler);
app.use(errorHandler);
export default app;
