import mongoose from "mongoose";
/**
 * A recurring MONTHLY spending limit. It is not tied to one month: the same limit applies to every
 * calendar month, and progress is computed from that month's real spending when it is read.
 * There is at most one budget per (user, category), where category "ALL" is the overall limit.
 */
const budgetSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: [true, "Id is required to create Budget"],
            unique: true,
            index: true
        },
        userId: {
            type: String,
            required: [true, "UserId is required to create Budget"],
            index: true
        },
        category: {
            type: String,
            required: [true, "Category is required to create Budget"]
        },
        amount: {
            type: Number,
            required: [true, "Amount is required to create Budget"],
            min: [0.01, "Budget must be greater than zero"]
        }
    },
    {
        timestamps: true
    }
);
budgetSchema.index({ userId: 1, category: 1 }, { unique: true });
const Budget = mongoose.model("budget", budgetSchema);
export default Budget;
