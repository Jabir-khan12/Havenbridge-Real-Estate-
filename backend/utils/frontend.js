/**
 * Shared frontend-URL helpers used across multiple controllers.
 */

/**
 * Resolve the frontend base URL from the request origin or env vars.
 * Duplicated previously in authController, leaseController, reservationController, paymentController.
 */
export function getFrontendBaseUrl(req) {
  const envBase = process.env.FRONTEND_BASE_URL;
  const origin = req?.headers?.origin;
  if (origin && origin.startsWith("http")) return origin;
  return envBase || "http://localhost:5173";
}

/**
 * Build Stripe-style success/cancel URLs for checkout flows.
 */
export function buildCheckoutUrls(req, pathPrefix = "/payment") {
  const base = getFrontendBaseUrl(req);
  return {
    successUrl: `${base}${pathPrefix}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${base}${pathPrefix}/cancel?session_id={CHECKOUT_SESSION_ID}`,
  };
}
