// backend/middlewares/securityMiddleware.js
import rateLimit from "express-rate-limit";

export function buildCorsOptions() {
  const raw = process.env.CORS_ORIGIN;
  const isProd = String(process.env.NODE_ENV || "").toLowerCase() === "production";

  if (!raw) {
    if (isProd) {
      // In production, reject requests from unknown origins when CORS_ORIGIN is not set.
      console.warn("[security] CORS_ORIGIN not set in production — only same-origin requests allowed.");
      return { origin: false, credentials: true };
    }
    // Local dev: allow localhost origins only.
    return {
      origin(origin, cb) {
        if (!origin) return cb(null, true);
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
        return cb(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
    };
  }

  const allowlist = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    origin(origin, cb) {
      // allow same-origin / server-to-server / curl
      if (!origin) return cb(null, true);
      if (allowlist.includes(origin)) return cb(null, true);
      return cb(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  };
}

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300, // per IP
  standardHeaders: true,
  legacyHeaders: false,
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30, // login/register endpoints
  standardHeaders: true,
  legacyHeaders: false,
});
