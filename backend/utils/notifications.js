import Notification from "../models/Notification.js";

/**
 * Insert notifications for a list of user IDs (deduped, null-safe).
 * Duplicated previously in bookingController, leaseController, paymentController.
 */
export async function notifyUsers(userIds, payload) {
  const uniq = Array.from(new Set((userIds || []).filter(Boolean).map(String)));
  if (uniq.length === 0) return;
  await Notification.insertMany(uniq.map((id) => ({ user: id, ...payload })));
}
