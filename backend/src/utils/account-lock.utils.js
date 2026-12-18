import Account from "../models/account.model.js";
/**
 * Serialises balance-changing work on one account.
 *
 * MongoDB transactions use snapshot isolation: two concurrent requests can both read "balance = 100",
 * both pass the check and both insert a debit (write skew), because they write different documents.
 * Writing to the SAME document makes MongoDB detect the clash: the second transaction aborts with a
 * WriteConflict. Call this inside the transaction BEFORE reading the balance.
 */
const lockAccountForUpdate = async (accountId, session) => {
    await Account.updateOne({ id: accountId }, { $inc: { lockVersion: 1 } }, { session });
};
/** True when the error is MongoDB telling us another transaction touched the same account first. */
const isWriteConflict = (err) =>
    err?.code === 112 ||
    err?.codeName === "WriteConflict" ||
    (typeof err?.hasErrorLabel === "function" && err.hasErrorLabel("TransientTransactionError"));
const CONFLICT_MESSAGE =
    "Another update to this account was in progress. Nothing was changed, please try again!";
export { lockAccountForUpdate, isWriteConflict, CONFLICT_MESSAGE };
