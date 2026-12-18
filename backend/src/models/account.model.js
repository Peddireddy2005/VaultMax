import mongoose from "mongoose";
import { getAccountBalanceWithSession } from "../utils/finance.utils.js";
const accountSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: [true, "Id is required for creating account"],
            unique: [true, "Id already existed"],
            index: true
        },
        userId: {
            type: String,
            required: [true, "UserId is required fro creating account"],
            index: true
        },
        source: {
            type: String,
            enum: {
                values: ["CASH", "BANK ACCOUNT"],
                message: "Status should be either CASH or BANK ACCOUNT"
            },
            default: "BANK ACCOUNT"
        },
        name: {
            type: String,
            default: "PERSONAL"
        },
        // Bumped by every balance-changing transaction; see utils/account-lock.utils.js
        lockVersion: {
            type: Number,
            default: 0
        }
    },
    {
        timestamps: true
    }
);
accountSchema.index({ id: 1, userId: 1 });
accountSchema.methods.getBalance = async function () {
    return await getAccountBalanceWithSession(this.id);
};
const Account = mongoose.model("account", accountSchema);
export default Account;
