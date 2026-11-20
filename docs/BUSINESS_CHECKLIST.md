# SlimBar Commercial Launch & Business Checklist

A step-by-step non-code operational roadmap to take SlimBar from beta to a compliant, profitable SaaS business.

---

## 1. Business Entity & Banking Structure

- [ ] **Decide Entity Type**:
  - **Phase 1 (Beta & Initial Launch)**: **Sole Proprietorship**. Zero setup fees, minimal compliance, instant setup under your personal PAN card.
  - **Phase 2 (When MRR exceeds $2,000/mo or liability protection needed)**: Transition to a **Private Limited Company (Pvt Ltd)** or **LLP** for corporate liability protection and equity structuring.
- [ ] **Current Bank Account**:
  - Open a dedicated Business Current Account (e.g. HDFC Bank, ICICI Bank, or Axis Bank) in the trade name (or personal name if sole proprietor).
  - Enable **International inward remittances**, obtain the branch **SWIFT/BIC Code**, and configure automatic issuance of **e-FIRC / BIRC** (Foreign Inward Remittance Certificate) for every payout.

---

## 2. Indian Taxation & CA Consultation Questions

When consulting with your Chartered Accountant (CA), review these exact questions:

### A. GST (Goods & Services Tax)
1. **Export of Services**: Since payments are received from Lemon Squeezy (incorporated in the US) in foreign currency (USD), SaaS sales qualify as **Export of Services**.
2. **Zero-Rated Supply & LUT**:
   - Obtain GST registration.
   - File the annual **Letter of Undertaking (LUT)** on form `GST RFD-11` on the GST portal.
   - This permits exporting digital software licenses at a **0% effective GST rate** without paying 18% IGST upfront and claiming refunds later.
3. **Monthly/Quarterly Filings**: File form `GSTR-1` (declaring zero-rated export turnover) and `GSTR-3B`.

### B. Income Tax & Section 44ADA
1. **Presumptive Taxation (Section 44ADA)**:
   - If gross annual SaaS/tech receipts are under ₹75 Lakhs (~$90,000 USD), evaluate declaring 50% of gross receipts as taxable profit under Section 44ADA.
   - Eliminates the mandatory maintenance of complex accounting books and statutory tax audits under Section 44AB.
2. **Advance Tax**: Pay advance tax in 4 quarterly installments (June 15, Sept 15, Dec 15, March 15).

---

## 3. Legal & Refund Pages Live Status

Ensure the public marketing site ([`apps/web`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/web)) has all required legal pages published:

- [ ] **Privacy Policy** (`https://slimbar.app/privacy`): Covers local storage, Google Calendar limited use, client-side encryption, and data deletion rights.
- [ ] **Terms of Service** (`https://slimbar.app/terms`): Software license terms, device limits (up to 3 devices per license), and limitation of liability.
- [ ] **Refund Policy** (`https://slimbar.app/refund`): 
  - 14-day no-questions-asked refund policy on all initial purchases.
  - Clear instructions on how to request a refund via `support@slimbar.app`.
- [ ] **Merchant of Record Disclosure**: Statement on checkout pages: *"Payments securely processed by Lemon Squeezy, our authorized Merchant of Record."*

---

## 4. Lemon Squeezy Store Setup & Verification

- [ ] **Identity & Store Verification**:
  - Sign up at [lemonsqueezy.com](https://www.lemonsqueezy.com).
  - Submit business/personal KYC documentation and link bank account.
- [ ] **Create Product & Variants**:
  - **Product Name**: `SlimBar Pro`
  - **Variant 1**: `Pro Monthly` — $2.99 / month (recurring subscription).
  - **Variant 2**: `Pro Yearly` — $19.99 / year (recurring subscription, ~44% discount).
  - **Variant 3**: `Pro Lifetime` — $49.99 (one-time payment, lifetime updates).
- [ ] **Webhook Integration**:
  - In Lemon Squeezy Dashboard > **Settings** > **Webhooks**:
  - Add Webhook URL: `https://api.slimbar.app/v1/webhooks/lemonsqueezy`
  - Select events:
    - `order_created`
    - `subscription_created`
    - `subscription_updated`
    - `subscription_cancelled`
    - `subscription_expired`
    - `order_refunded`
  - Copy the signing secret and set it in Cloudflare Worker via:
    `wrangler secret put LS_WEBHOOK_SECRET`
- [ ] **Variant ID Mapping**: Update variant IDs in `apps/api/src/routes/webhooks.ts` or set via Worker environment variables.

---

## 5. Post-Beta Pricing & Conversion Plan

1. **Beta Launch (Weeks 1–4)**:
   - Provide free access to beta testers with test license keys.
   - Gather user feedback on widget stability and CPU/battery footprint.
2. **Early Bird Founder Offer (Week 5)**:
   - Launch on Product Hunt and Twitter/X with an **Early Bird Lifetime Deal: $29** (limited to first 500 customers).
   - Promotes rapid upfront cash flow and builds word-of-mouth advocates.
3. **Price Elasticity Testing (Month 2+)**:
   - A/B test pricing points on the pricing page:
     - Tier A: $2.99/mo | $19.99/yr | $49.99 lifetime
     - Tier B: $3.99/mo | $29.99/yr | $69.00 lifetime
   - Track conversion rate and Customer Lifetime Value (LTV).
4. **Student & Open Source Contributor Discounts**:
   - 50% discount program for verified students (`.edu` emails) and active open-source contributors to seed organic word-of-mouth growth.

