/**
 * Shared reservation config helpers.
 * Duplicated previously in reservationController and paymentController.
 */

export function getReservationFeePercent() {
  const raw = process.env.RESERVATION_FEE_PERCENT;
  const n = raw == null || raw === "" ? 2 : Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 100) return 2;
  return n;
}

export function getReservationDurationHours() {
  const raw = process.env.RESERVATION_DURATION_HOURS;
  const n = raw == null || raw === "" ? 48 : Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 24 * 30) return 48;
  return n;
}

export function getFeePaymentWindowMinutes() {
  const raw = process.env.RESERVATION_FEE_WINDOW_MINUTES;
  const n = raw == null || raw === "" ? 30 : Number(raw);
  if (!Number.isFinite(n) || n <= 1 || n > 24 * 60) return 30;
  return n;
}

export function toMinorUnitFromMajor(amountMajor, currency = "pkr") {
  const n = Number(amountMajor);
  if (!Number.isFinite(n) || n < 0) return 0;
  const factor = 100;
  return Math.trunc(Math.round(n * factor));
}
