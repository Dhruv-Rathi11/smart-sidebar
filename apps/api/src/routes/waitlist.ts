import { Hono } from 'hono';
import { WaitlistReq } from '@slimbar/shared';
import { verifyTurnstileToken } from '../lib/turnstile';
import { sendEmail } from '../lib/resend';
import { rateLimit } from '../middleware/rateLimit';

export const waitlistRoute = new Hono<{ Bindings: any }>();

waitlistRoute.post('/', rateLimit(5, 60), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = WaitlistReq.safeParse(body);
  if (!parsed.success) {
    return c.json(
      {
        ok: false,
        error: 'Invalid waitlist request',
        details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
      400
    );
  }

  const { email, source, turnstileToken, honeypot } = parsed.data;

  // Honeypot check: silently drop automated spam
  if (honeypot && honeypot.trim().length > 0) {
    return c.json({ ok: true });
  }

  // 1. Verify Turnstile token
  const turnstileSecret = c.env.TURNSTILE_SECRET;
  if (turnstileSecret) {
    const clientIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for');
    const isValid = await verifyTurnstileToken(turnstileToken, turnstileSecret, clientIp);
    if (!isValid) {
      return c.json({ ok: false, error: 'Anti-bot verification failed' }, 403);
    }
  }

  // 2. Insert into D1 (INSERT OR IGNORE)
  const db = c.env.DB as D1Database;
  if (!db) {
    return c.json({ ok: false, error: 'Database unavailable' }, 500);
  }

  const now = Date.now();
  try {
    await db
      .prepare('INSERT OR IGNORE INTO waitlist (email, source, created_at) VALUES (?, ?, ?)')
      .bind(email.toLowerCase().trim(), source || null, now)
      .run();
  } catch (err: any) {
    console.error('[Waitlist DB Error]', err);
    return c.json({ ok: false, error: 'Database operation failed' }, 500);
  }

  // 3. Send confirmation email if Resend API key configured
  const resendApiKey = c.env.RESEND_API_KEY;
  if (resendApiKey && resendApiKey !== 'dummy') {
    try {
      await sendEmail({
        apiKey: resendApiKey,
        to: email,
        subject: 'Welcome to the SlimBar Early Access Waitlist! ⚡',
        html: `
          <div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
            <h2>Welcome to SlimBar! ⚡</h2>
            <p>Thanks for joining the early access waitlist. We are building the cleanest, most unobtrusive floating dock for your browser.</p>
            <p>We'll notify you the moment your early build is ready to install.</p>
            <p>— The SlimBar Team</p>
          </div>
        `,
      });
    } catch (emailErr) {
      console.warn('[Waitlist Email Error]', emailErr);
    }
  }

  return c.json({ ok: true });
});
