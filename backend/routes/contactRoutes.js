import express from 'express';
import rateLimit from 'express-rate-limit';
import { submitContact } from '../controllers/contactController.js';

const router = express.Router();

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, message: "Too many contact submissions. Please try again later." },
});

// POST /api/contact
router.post('/', contactLimiter, submitContact);

export default router;
