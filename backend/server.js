import dotenv from "dotenv";
dotenv.config();
import mongoose from "mongoose";
import app from "./src/app.js";
import connectDB from "./src/config/db.config.js";
import { getJwtSecret } from "./src/utils/auth.utils.js";
const PORT = process.env.PORT || 3000;
const start = async () => {
    // Fail fast on misconfiguration instead of serving a half-working API
    getJwtSecret();
    await connectDB();
    const server = app.listen(PORT, () => {
        console.log(`Server is live and hosted on http://localhost:${PORT}`);
    });
    const shutdown = (signal) => {
        console.log(`${signal} received, shutting down gracefully...`);
        server.close(async () => {
            await mongoose.disconnect();
            process.exit(0);
        });
        // Force-exit if connections refuse to drain
        setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
};
start().catch((err) => {
    console.error("Failed to start server: ", err.message);
    process.exit(1);
});
