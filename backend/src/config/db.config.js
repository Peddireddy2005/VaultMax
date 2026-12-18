import mongoose from "mongoose";
/**
 * - Connects to MongoDB using MONGODB_URL
 * - Throws on failure so the caller decides how to exit (server.js handles it)
 * - NOTE: services use multi-document transactions, which require a replica set (Atlas works out of the box)
 */
const connectDB = async () => {
    const MONGODB_URL = process.env.MONGODB_URL;
    if (!MONGODB_URL) {
        throw new Error("MONGODB_URL is not set!");
    }
    await mongoose.connect(MONGODB_URL, { serverSelectionTimeoutMS: 10000 });
    console.log("DB is connected to the Server!");
};
export default connectDB;
