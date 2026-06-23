import { sendMail } from "./mailer.js";

/**
 * Send an email and build the debug-friendly response fields.
 * Consolidates the duplicated pattern from registerUser, resendVerification, forgotPassword.
 *
 * @param {Object}  opts
 * @param {string}  opts.to           - Recipient email
 * @param {Object}  opts.mail         - { subject, html } from email template builder
 * @param {string}  opts.debugUrlKey  - Response key name for the debug URL (e.g. "debugVerifyUrl")
 * @param {string}  opts.debugUrl     - The action URL to expose when in debug mode
 * @returns {{ mailResult: Object, applyToResponse: (resp: Object) => void }}
 */
export async function sendMailWithDebugInfo({ to, mail, debugUrlKey, debugUrl }) {
  let mailResult = null;
  try {
    mailResult = await sendMail({ to, ...mail });
  } catch (e) {
    mailResult = { delivered: false, failed: true, error: e?.message || String(e) };
  }

  function applyToResponse(resp) {
    const mailMode = String(process.env.MAIL_MODE || "").toLowerCase();
    const allowDebug = process.env.NODE_ENV !== "production" || mailMode === "debug";

    if (allowDebug) {
      if (
        (!process.env.SMTP_HOST && !process.env.SMTP_SERVICE) ||
        mailMode === "silent" ||
        (mailResult && mailResult.delivered === false)
      ) {
        resp[debugUrlKey] = debugUrl;
      } else if (mailResult && mailResult.debugUrl) {
        resp[debugUrlKey] = mailResult.debugUrl;
      }
    }

    if (mailResult && mailResult.delivered === false) {
      resp.emailDelivery = mailResult.failed ? "failed" : "pending";
      if (process.env.NODE_ENV !== "production" && mailResult.error) {
        resp.emailError = mailResult.error;
      }
    } else {
      resp.emailDelivery = "sent";
    }
  }

  return { mailResult, applyToResponse };
}
