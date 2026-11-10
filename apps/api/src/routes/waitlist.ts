import { Hono } from 'hono';
import { WaitlistRequestSchema } from '@slimbar/shared';
import { verifyTurnstileToken } from '../lib/turnstile';
import { sendEmail } from '../lib/resend';
import { rateLimit } from '../middleware/rateLimit';

export const waitlistRoute = new Hono<{ Bindings: any }>();

waitlistRoute.post('/', rateLimit(5, 60), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = WaitlistRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid waitlist request', details: parsed.error.issues }, 400);
  }

  const { email, source, turnstileToken } = parsed.data;

  // 1. Verify Turnstile
  const turnstileSecret = c.env.TURNSTILE_SECRET;
  if (turnstileSecret) {
    const isValid = await verifyTurnstileToken(turnstileToken, turnstileSecret, c.req.header('cf-connecting-ip'));
    if (!isValid) {
      return c.json({ error: 'Anti-bot verification failed' }, 403);
    }
  }

  // 2. Insert into D1
  const db = c.env.DB as D1Database;
  const now = Date.now();

  try {
    await db
      .prepare('INSERT INTO waitlist (email, source, created_at) VALUES (?, ?, ?)')
      .bind(email.toLowerCase(), source, now)
      .run();
  } catch (err: any) {
    // If duplicate email, succeed quietly
    if (err?.message?.includes('UNIQUE')) {
      return c.json({ success: true, message: 'You are already on the waitlist!' });
    }
    return c.json({ error: 'Failed to record waitlist entry' }, 500);
  }

  // 3. Send confirmation email if Resend API key configured
  const resendApiKey = c.env.RESEND_API_KEY;
  if (resendApiKey) {
    await sendEmail({
      apiKey: resendApiKey,
      to: email,
      subject: "Welcome to the SlimBar Early Access Waitlist! ⚡",
      html: `
        <div style="font-family: sans-serif; line-height: 1.6; color: #1e293b;">
          <h2>Welcome to SlimBar! ⚡</h2>
          <p>Thanks for joining the early access waitlist. We are building the cleanest, most unobtrusive floating dock for your browser.</p>
          <p>We'll notify you the moment your early build is ready to install.</p>
          <p>— The SlimBar Team</p>
        </div>
      `,
    });
  }

  return c.json({ success: true, message: 'Added to waitlist successfully' });
});

