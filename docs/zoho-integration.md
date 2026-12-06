# Zoho CRM and Zoho Books Integration

BuyFacts integrates with **Zoho CRM (v8)** and **Zoho Books (v3)** using the **United States data center** (`accounts.zoho.com` and `www.zohoapis.com`).

## Architecture

- **OAuth & Configuration** (`lib/zoho/auth.ts`): Manages OAuth 2.0 refresh-token exchange and in-memory access-token caching (refreshed 60 seconds prior to expiry). When Zoho credentials are not configured, sync helpers skip gracefully without blocking user-facing requests.
- **Zoho CRM Client** (`lib/zoho/crm.ts`): Upserts Leads via `POST /crm/v8/Leads/upsert` using `Email` as the duplicate-check field.
- **Zoho Books Client** (`lib/zoho/books.ts`): Looks up or creates a customer via `/books/v3/contacts`, creates an invoice via `/books/v3/invoices`, and records customer payments via `/books/v3/customerpayments`.

## Triggered Workflows

1. **Verified Contact Inquiries** (`app/api/verify-email/route.ts`): After email verification, syncs the contact submission to Zoho CRM with `Lead_Source = "BuyFacts Contact Form"`.
2. **Verified Founding Client Registrations** (`app/api/verify-email/route.ts`): After email verification, syncs the registration to Zoho CRM with `Lead_Source = "BuyFacts Founding Client"`.
3. **Newsletter Subscriptions** (`app/api/subscribe/route.ts`): Syncs new subscribers to Zoho CRM with `Lead_Source = "BuyFacts Newsletter"`.
4. **Completed Venmo / PayPal Payments** (`app/api/payments/capture-venmo-order/route.ts`): Finds or creates the customer in Zoho Books, creates a `$100.00` invoice for `BuyFacts Founding Client Access`, records the payment against that invoice, and updates the Lead in Zoho CRM.

## Environment Variables

Add the following variables to `.env`:

```env
ZOHO_REGION=us
ZOHO_CLIENT_ID=...
ZOHO_CLIENT_SECRET=...
ZOHO_REFRESH_TOKEN=...
ZOHO_ORGANIZATION_ID=...
```

Required Zoho OAuth scopes for the refresh token:
- `ZohoCRM.modules.leads.ALL`
- `ZohoBooks.fullaccess.all` (or `ZohoBooks.contacts.ALL`, `ZohoBooks.invoices.ALL`, `ZohoBooks.customerpayments.ALL`)

## Generating `ZOHO_REFRESH_TOKEN` via OAuth Routes

If using a Zoho **Server-based Application**, register `<your-origin>/api/auth/zoho/callback` as an Authorized Redirect URI in the Zoho API Console (`api-console.zoho.com`), sign in as a `super_admin` in BuyFacts, and visit:

1. `GET /api/auth/zoho/connect` — redirects to Zoho Accounts with a CSRF state cookie.
2. `GET /api/auth/zoho/callback` — validates the state cookie, exchanges the authorization code, and returns the `refreshToken` to store in `ZOHO_REFRESH_TOKEN`.

Optional override in `.env`:

```env
ZOHO_REDIRECT_URI=https://yourdomain.com/api/auth/zoho/callback
```

## Testing

Run the Zoho unit and integration tests with:

```bash
npx tsx --test tests/zoho-integration.test.ts
```
