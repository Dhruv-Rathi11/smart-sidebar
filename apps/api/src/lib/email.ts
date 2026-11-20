export interface SendLicenseEmailOptions {
  apiKey: string;
  to: string;
  licenseKey: string;
  from?: string;
  supportEmail?: string;
  refundPolicyUrl?: string;
}

/**
 * Builds the responsive HTML body for the SlimBar Pro license delivery email.
 */
export function buildLicenseEmailHtml(
  licenseKey: string,
  options?: {
    supportEmail?: string;
    refundPolicyUrl?: string;
  }
): string {
  const supportEmail = options?.supportEmail || 'support@slimbar.dev';
  const refundPolicyUrl = options?.refundPolicyUrl || 'https://slimbar.dev/refund';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your SlimBar Pro License Key</title>
</head>
<body style="margin: 0; padding: 32px 16px; background-color: #090d16; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #f1f5f9;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; margin: 0 auto; background-color: #111827; border: 1px solid #1f2937; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.5);">
    <!-- Header -->
    <tr>
      <td style="padding: 32px 32px 16px 32px; border-bottom: 1px solid #1f2937;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 700; color: #38bdf8; letter-spacing: -0.5px;">SlimBar Pro ⚡</h1>
        <p style="margin: 6px 0 0 0; font-size: 14px; color: #94a3b8;">Your browser sidebar productivity workspace</p>
      </td>
    </tr>

    <!-- Body -->
    <tr>
      <td style="padding: 32px;">
        <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #cbd5e1;">
          Thank you for purchasing <strong>SlimBar Pro</strong>! Below is your personal license key, valid for activating on up to <strong>3 browser instances</strong>:
        </p>

        <!-- License Key Box -->
        <div style="background-color: #030712; border: 1px solid #2563eb; border-radius: 8px; padding: 20px; text-align: center; margin: 24px 0;">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #93c5fd; margin-bottom: 8px; font-weight: 600;">Your License Key</div>
          <code style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace; font-size: 20px; font-weight: 700; color: #60a5fa; letter-spacing: 2px; user-select: all;">${licenseKey}</code>
        </div>

        <!-- Activation Steps -->
        <div style="background-color: #1e293b; border-radius: 8px; padding: 20px; margin-bottom: 28px;">
          <h2 style="margin: 0 0 12px 0; font-size: 14px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: #e2e8f0;">Activation Steps</h2>
          <ol style="margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.8; color: #cbd5e1;">
            <li>Open the SlimBar sidebar in Chrome or open the <strong>Options page</strong>.</li>
            <li>Click the <strong>License</strong> tab on the left menu.</li>
            <li>Paste your license key above and click <strong>Activate</strong>.</li>
          </ol>
        </div>

        <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #94a3b8;">
          Keep this email safe for future reference. Because license keys are stored as irreversible cryptographic hashes on our servers, your key cannot be recovered if lost (though you can request a regeneration).
        </p>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 24px 32px; background-color: #0b0f19; border-top: 1px solid #1f2937; font-size: 12px; line-height: 1.6; color: #64748b;">
        <p style="margin: 0 0 6px 0;">
          Questions or issues? Contact support at <a href="mailto:${supportEmail}" style="color: #38bdf8; text-decoration: none;">${supportEmail}</a>.
        </p>
        <p style="margin: 0;">
          Protected by our <a href="${refundPolicyUrl}" style="color: #38bdf8; text-decoration: none;">14-day refund policy</a>.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Sends a license key delivery email via the Resend API.
 */
export async function sendLicenseEmail(options: SendLicenseEmailOptions): Promise<boolean> {
  const {
    apiKey,
    to,
    licenseKey,
    from = 'SlimBar <hello@slimbar.dev>',
    supportEmail,
    refundPolicyUrl,
  } = options;

  if (!apiKey) {
    console.warn('[Resend Email] No RESEND_API_KEY provided; skipping email delivery');
    return false;
  }

  const html = buildLicenseEmailHtml(licenseKey, { supportEmail, refundPolicyUrl });

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Your SlimBar Pro license key',
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[Resend Email Failed]', res.status, errText);
      return false;
    }

    return true;
  } catch (err) {
    console.error('[Resend Email Network Error]', err);
    return false;
  }
}

