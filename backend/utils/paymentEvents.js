/**
 * Shared payment-event helper used by paymentController.
 */

export function safePushEvent(payment, type, message) {
  payment.events = payment.events || [];
  payment.events.push({ type, message, at: new Date() });
}
