import { sendMail } from '../utils/mailer.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitContact(req, res) {
  try {
    const { name, email, message } = req.body || {};

    if (!name || !email || !message) {
      return res.status(400).json({ ok: false, message: 'name, email and message are required' });
    }

    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ ok: false, message: 'Invalid email address' });
    }

    if (name.length > 200 || email.length > 254 || message.length > 5000) {
      return res.status(400).json({ ok: false, message: 'Input exceeds maximum length' });
    }

    const admin = process.env.CONTACT_ADMIN_EMAIL || 'jabir6k17@gmail.com';

    const subject = `Contact form: ${name} <${email}>`;
    const text = `Message from ${name} <${email}>:\n\n${message}`;

    const mailResult = await sendMail({ to: admin, subject, text });

    return res.status(200).json({ ok: true, mail: mailResult });
  } catch (err) {
    console.error('contact submit error', err?.message || err);
    return res.status(500).json({ ok: false, message: 'Internal error' });
  }
}
