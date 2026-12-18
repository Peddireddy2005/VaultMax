import mongoose from "mongoose";
const ledgerSchema = new mongoose.Schema({
    id: {
        type: String,
        required: [true, "Id is required to Create Ledger"],
        unique: true,
        immutable: true,
        index: true
    },
    accountId: {
        type: String,
        required: [true, "accountId is required to Create Ledger"],
        index: true,
        immutable: true
    },
    transactionId: {
        type: String,
        required: [true, "transactionId is required to Create Ledger"],
        index: true,
        immutable: true
    },
    type: {
        type: String,
        enum: {
            values: ["CREDIT", "DEBIT", "SELF"],
            message: "type should be CREDIT, DEBIT, or SELF"
        },
        required: true,
        immutable: true
    },
    direction: {
        type: String,
        enum: {
            values: ["IN", "OUT"],
            message: "direction should be either IN or OUT"
        },
        immutable: true
    },
    amount: {
        type: Number,
        required: [true, "amount is required to Create Ledger"],
        immutable: true,
        min: [0, "Amount can't be in negative"]
    }
});
function preventLedgerModification() {
    const opts = typeof this.getOptions === "function" ? this.getOptions() : undefined;
    if (opts && opts.allowTransactionDelete === true) {
        return;
    }
    throw new Error("Ledger Entries are Immutable");
}
ledgerSchema.index({ accountId: 1, type: 1 });
ledgerSchema.pre("findOneAndUpdate", preventLedgerModification);
ledgerSchema.pre("deleteMany", preventLedgerModification);
ledgerSchema.pre("deleteOne", preventLedgerModification);
ledgerSchema.pre("findOneAndDelete", preventLedgerModification);
ledgerSchema.pre("findOneAndReplace", preventLedgerModification);
ledgerSchema.pre("replaceOne", preventLedgerModification);
ledgerSchema.pre("updateMany", preventLedgerModification);
ledgerSchema.pre("updateOne", preventLedgerModification);
const Ledger = mongoose.model("ledger", ledgerSchema);
export default Ledger;
