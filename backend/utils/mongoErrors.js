/**
 * Shared MongoDB error-detection helpers.
 * Previously duplicated across propertyController, bookingController, leaseController.
 */

export function isMongoNetworkError(error) {
  const msg = String(error?.message || "").toLowerCase();
  const name = String(error?.name || "").toLowerCase();
  return (
    msg.includes("timed out") ||
    name.includes("mongonetworkerror") ||
    name.includes("networkerror")
  );
}

export function isRetryableMongoTxnError(err) {
  const labels = err?.errorLabels;
  if (
    Array.isArray(labels) &&
    (labels.includes("TransientTransactionError") ||
      labels.includes("UnknownTransactionCommitResult"))
  ) {
    return true;
  }
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("transienttransactionerror") ||
    msg.includes("unknowntransactioncommitresult") ||
    msg.includes("please retry your operation") ||
    msg.includes("catalog changes")
  );
}
