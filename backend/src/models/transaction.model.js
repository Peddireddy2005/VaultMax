import mongoose from "mongoose";
const transactionSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            required: [true, "Id is required to create Transaction"],
            unique: true,
            index: true
        },
        accountId: {
            type: String,
            required: [true, "Account Id is required to create Transaction"],
            index: true
        },
        amount: {
            type: Number,
            required: [true, "Amount is required to create Transaction"],
            min: [0, "Amount can't be in negative"]
        },
        details: {
            type: String
        },
        paymentMethod: {
            type: String,
            enum: {
                values: ["CASH", "UPI", "CARD"],
                message: "methods should be card, cash, upi"
            },
            required: true
        },
        category: {
            type: String,
            enum: {
                values: [
                    "FASHION",
                    "REPAIR",
                    "TRAVEL",
                    "PERSONAL CARE",
                    "BREAKFAST",
                    "LUNCH",
                    "DINNER",
                    "FOOD",
                    "GROCERIES",
                    "SHOPPING",
                    "ENTERTAINMENT",
                    "FUEL",
                    "SERVICES",
                    "EDUCATION",
                    "BILL PAYMENTS",
                    "MONEY TRANSFER",
                    "SELF TRANSFER",
                    "MONEY RECEIVED",
                    "MISCELLANEOUS",
                    "CASH WITHDRAWAL",
                    "SALARY",
                    "OTHERS",
                    "SETTLEMENT",
                    "LEND"
                ],
                message: "categories"
            },
            required: true
        },
        timeline: {
            type: String,
            required: [
                true,
                "Timeline is required to create Transaction. format {dd-mm-yyyy, hh:mm:ss}"
            ]
        }
    },
    {
        timestamps: true
    }
);
transactionSchema.index({ id: 1, accountId: 1 });
const Transaction = mongoose.model("transaction", transactionSchema);
export default Transaction;
