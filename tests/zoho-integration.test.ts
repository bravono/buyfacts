import test from "node:test";
import assert from "node:assert/strict";
import {
  buildZohoAuthUrl,
  clearZohoTokenCache,
  createZohoBooksInvoice,
  exchangeZohoAuthorizationCode,
  findOrCreateZohoBooksCustomer,
  getZohoAccessToken,
  getZohoConfig,
  getZohoRedirectUri,
  isZohoConfigured,
  runAfterResponse,
  splitPersonName,
  syncInvoiceToZohoBooks,
  syncLeadToZohoCrm,
  upsertZohoLead,
  ZohoApiError,
} from "../lib/zoho";
import { GET as connectGet } from "../app/api/auth/zoho/connect/route";
import { GET as callbackGet } from "../app/api/auth/zoho/callback/route";
import { signJWT } from "../lib/auth/jwt";
import { AUTH_COOKIE_NAME } from "../lib/auth/session";
import { prisma } from "../lib/prisma";

const US_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  ZOHO_REGION: "us",
  ZOHO_CLIENT_ID: "test_client_id",
  ZOHO_CLIENT_SECRET: "test_client_secret",
  ZOHO_REFRESH_TOKEN: "test_refresh_token_123456",
  ZOHO_ORGANIZATION_ID: "org_999",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

test("Zoho Config & Region Resolution", async (t) => {
  await t.test("defaults to United States data center (.com)", () => {
    const cfg = getZohoConfig({ NODE_ENV: "test" });
    assert.equal(cfg.region, "us");
    assert.equal(cfg.accountsUrl, "https://accounts.zoho.com");
    assert.equal(cfg.apiBaseUrl, "https://www.zohoapis.com");
  });

  await t.test("falls back to us for unrecognized region values", () => {
    const cfg = getZohoConfig({ NODE_ENV: "test", ZOHO_REGION: "mars" });
    assert.equal(cfg.region, "us");
    assert.equal(cfg.accountsUrl, "https://accounts.zoho.com");
  });

  await t.test("isZohoConfigured rejects placeholder values and distinguishes crm vs books", () => {
    assert.equal(
      isZohoConfigured("crm", {
        NODE_ENV: "test",
        ZOHO_CLIENT_ID: "your_zoho_client_id_here",
        ZOHO_CLIENT_SECRET: "secret",
        ZOHO_REFRESH_TOKEN: "token",
      }),
      false
    );

    const crmOnlyEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      ZOHO_CLIENT_ID: "cid",
      ZOHO_CLIENT_SECRET: "csec",
      ZOHO_REFRESH_TOKEN: "rtok",
    };
    assert.equal(isZohoConfigured("crm", crmOnlyEnv), true);
    assert.equal(isZohoConfigured("books", crmOnlyEnv), false);
    assert.equal(isZohoConfigured("books", US_ENV), true);
  });
});

test("Zoho OAuth Access Token Caching & Errors", async (t) => {
  t.beforeEach(() => {
    clearZohoTokenCache();
  });

  await t.test("fetches token from US accounts endpoint and caches it", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async (input) => {
      calls += 1;
      assert.equal(String(input), "https://accounts.zoho.com/oauth/v2/token");
      return jsonResponse({ access_token: "access_abc", expires_in: 3600 });
    };

    const t1 = await getZohoAccessToken(mockFetch, US_ENV);
    const t2 = await getZohoAccessToken(mockFetch, US_ENV);
    assert.equal(t1, "access_abc");
    assert.equal(t2, "access_abc");
    assert.equal(calls, 1);
  });

  await t.test("throws ZohoApiError when token endpoint returns error", async () => {
    const mockFetch: typeof fetch = async () =>
      jsonResponse({ error: "invalid_code" }, 400);

    await assert.rejects(
      () => getZohoAccessToken(mockFetch, US_ENV),
      (err: unknown) => err instanceof ZohoApiError && err.status === 400
    );
  });
});

test("Zoho CRM Lead Sync", async (t) => {
  t.beforeEach(() => {
    clearZohoTokenCache();
  });

  await t.test("splitPersonName handles single-word, multi-word, and empty names", () => {
    assert.deepEqual(splitPersonName({ name: "Madonna" }), {
      firstName: "",
      lastName: "Madonna",
    });
    assert.deepEqual(splitPersonName({ name: "Jane Mary Doe" }), {
      firstName: "Jane Mary",
      lastName: "Doe",
    });
    assert.deepEqual(splitPersonName({ name: "" }), {
      firstName: "",
      lastName: "Unknown",
    });
    assert.deepEqual(splitPersonName({ firstName: "Ada", lastName: "Lovelace" }), {
      firstName: "Ada",
      lastName: "Lovelace",
    });
  });

  await t.test("upsertZohoLead sends v8 upsert payload with Email duplicate check", async () => {
    let capturedBody: {
      data?: Array<Record<string, unknown>>;
      duplicate_check_fields?: string[];
    } = {};
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/oauth/v2/token")) {
        return jsonResponse({ access_token: "tok_crm", expires_in: 3600 });
      }
      assert.equal(url, "https://www.zohoapis.com/crm/v8/Leads/upsert");
      capturedBody = JSON.parse(String(init?.body || "{}"));
      return jsonResponse({
        data: [{ status: "success", action: "insert", details: { id: "lead_101" } }],
      });
    };

    const res = await upsertZohoLead(
      {
        email: "Alice@Example.com ",
        name: "Alice Smith",
        company: "Acme Co",
        leadSource: "BuyFacts Contact Form",
        interest: "Research",
        description: "Interested in Q1.",
      },
      { fetchImpl: mockFetch, env: US_ENV }
    );

    assert.equal(res.leadId, "lead_101");
    assert.equal(res.action, "insert");
    assert.ok(capturedBody.data);
    const leads = capturedBody.data;
    assert.equal(leads[0].Email, "alice@example.com");
    assert.equal(leads[0].First_Name, "Alice");
    assert.equal(leads[0].Last_Name, "Smith");
    assert.deepEqual(capturedBody.duplicate_check_fields, ["Email"]);
  });

  await t.test("upsertZohoLead rejects empty email", async () => {
    await assert.rejects(
      () => upsertZohoLead({ email: "   " }, { env: US_ENV }),
      (err: unknown) => err instanceof ZohoApiError && err.status === 400
    );
  });

  await t.test("syncLeadToZohoCrm skips when unconfigured and catches API errors", async () => {
    const skipped = await syncLeadToZohoCrm(
      { email: "test@example.com" },
      { env: { NODE_ENV: "test" } }
    );
    assert.equal(skipped.ok, true);
    assert.equal(skipped.skipped, true);

    const failingFetch: typeof fetch = async (input) => {
      if (String(input).includes("/oauth/v2/token")) {
        return jsonResponse({ access_token: "tok_crm", expires_in: 3600 });
      }
      return jsonResponse({ message: "Rate limit exceeded" }, 429);
    };

    const failed = await syncLeadToZohoCrm(
      { email: "test@example.com" },
      { fetchImpl: failingFetch, env: US_ENV }
    );
    assert.equal(failed.ok, false);
    assert.ok(failed.error?.includes("Rate limit exceeded"));
  });
});

test("Zoho Books Customer, Invoice & Payment Sync", async (t) => {
  t.beforeEach(() => {
    clearZohoTokenCache();
  });

  await t.test("findOrCreateZohoBooksCustomer reuses existing contact when found", async () => {
    let postCalled = false;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/oauth/v2/token")) {
        return jsonResponse({ access_token: "tok_books", expires_in: 3600 });
      }
      if (init?.method === "GET" && url.includes("/books/v3/contacts")) {
        return jsonResponse({ code: 0, contacts: [{ contact_id: "cust_existing_1" }] });
      }
      postCalled = true;
      return jsonResponse({});
    };

    const res = await findOrCreateZohoBooksCustomer(
      { email: "existing@example.com", name: "Existing User" },
      { fetchImpl: mockFetch, env: US_ENV }
    );
    assert.equal(res.customerId, "cust_existing_1");
    assert.equal(res.created, false);
    assert.equal(postCalled, false);
  });

  await t.test("createZohoBooksInvoice creates customer, invoice, and payment", async () => {
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push(`${init?.method || "GET"} ${url}`);
      if (url.includes("/oauth/v2/token")) {
        return jsonResponse({ access_token: "tok_books", expires_in: 3600 });
      }
      if (init?.method === "GET" && url.includes("/books/v3/contacts")) {
        return jsonResponse({ code: 0, contacts: [] });
      }
      if (init?.method === "POST" && url.includes("/books/v3/contacts")) {
        return jsonResponse({ code: 0, contact: { contact_id: "cust_new_42" } });
      }
      if (init?.method === "POST" && url.includes("/books/v3/invoices")) {
        return jsonResponse({
          code: 0,
          invoice: { invoice_id: "inv_77", invoice_number: "INV-000077" },
        });
      }
      if (init?.method === "POST" && url.includes("/books/v3/customerpayments")) {
        return jsonResponse({ code: 0, payment: { payment_id: "pay_88" } });
      }
      return jsonResponse({ message: "Unexpected endpoint" }, 500);
    };

    const res = await createZohoBooksInvoice(
      {
        customer: {
          email: "buyer@company.com",
          name: "Buyer Name",
          company: "Buyer Co",
        },
        lineItems: [
          {
            name: "BuyFacts Founding Client Access",
            rate: 100,
            quantity: 1,
          },
        ],
        referenceNumber: "TXN_12345",
        date: "2026-12-05",
        recordPayment: {
          amount: 100,
          paymentMode: "Venmo / PayPal",
          referenceNumber: "TXN_12345",
          date: "2026-12-05",
        },
      },
      { fetchImpl: mockFetch, env: US_ENV }
    );

    assert.equal(res.customerId, "cust_new_42");
    assert.equal(res.invoiceId, "inv_77");
    assert.equal(res.invoiceNumber, "INV-000077");
    assert.equal(res.paymentId, "pay_88");
    assert.equal(calls.length, 5);
  });

  await t.test("createZohoBooksInvoice rejects empty lineItems", async () => {
    await assert.rejects(
      () =>
        createZohoBooksInvoice(
          { customer: { email: "a@b.com" }, lineItems: [] },
          { env: US_ENV }
        ),
      (err: unknown) => err instanceof ZohoApiError && err.status === 400
    );
  });

  await t.test("syncInvoiceToZohoBooks skips without org id and catches API errors", async () => {
    const skipped = await syncInvoiceToZohoBooks(
      {
        customer: { email: "a@b.com" },
        lineItems: [{ name: "Item", rate: 10 }],
      },
      {
        env: {
          NODE_ENV: "test",
          ZOHO_CLIENT_ID: "cid",
          ZOHO_CLIENT_SECRET: "csec",
          ZOHO_REFRESH_TOKEN: "rtok",
        },
      }
    );
    assert.equal(skipped.ok, true);
    assert.equal(skipped.skipped, true);

    const failingFetch: typeof fetch = async (input) => {
      if (String(input).includes("/oauth/v2/token")) {
        return jsonResponse({ access_token: "tok_books", expires_in: 3600 });
      }
      return jsonResponse({ code: 1002, message: "Invalid organization_id" }, 400);
    };

    const failed = await syncInvoiceToZohoBooks(
      {
        customer: { email: "a@b.com" },
        lineItems: [{ name: "Item", rate: 10 }],
      },
      { fetchImpl: failingFetch, env: US_ENV }
    );
    assert.equal(failed.ok, false);
    assert.ok(failed.error?.includes("Invalid organization_id"));
  });
});

test("Zoho OAuth Authorization Flow Helpers & Route Handlers", async (t) => {
  await t.test("getZohoRedirectUri derives callback URL or uses ZOHO_REDIRECT_URI", () => {
    assert.equal(
      getZohoRedirectUri("https://buyfacts.com/api/auth/zoho/connect", {
        NODE_ENV: "test",
      }),
      "https://buyfacts.com/api/auth/zoho/callback"
    );
    assert.equal(
      getZohoRedirectUri("http://localhost:3000/api/auth/zoho/connect", {
        NODE_ENV: "test",
        ZOHO_REDIRECT_URI: "https://app.buyfacts.com/api/auth/zoho/callback",
      }),
      "https://app.buyfacts.com/api/auth/zoho/callback"
    );
  });

  await t.test("buildZohoAuthUrl builds US OAuth consent URL with offline access", () => {
    const url = new URL(
      buildZohoAuthUrl({
        redirectUri: "https://buyfacts.com/api/auth/zoho/callback",
        state: "state_123",
        env: US_ENV,
      })
    );
    assert.equal(url.origin, "https://accounts.zoho.com");
    assert.equal(url.pathname, "/oauth/v2/auth");
    assert.equal(url.searchParams.get("client_id"), "test_client_id");
    assert.equal(url.searchParams.get("access_type"), "offline");
    assert.equal(url.searchParams.get("prompt"), "consent");
    assert.equal(url.searchParams.get("state"), "state_123");
  });

  await t.test("exchangeZohoAuthorizationCode exchanges code for refresh token", async () => {
    const mockFetch: typeof fetch = async (input) => {
      assert.equal(String(input), "https://accounts.zoho.com/oauth/v2/token");
      return jsonResponse({
        access_token: "acc_1",
        refresh_token: "ref_1",
        expires_in: 3600,
        api_domain: "https://www.zohoapis.com",
      });
    };

    const res = await exchangeZohoAuthorizationCode({
      code: "auth_code_xyz",
      redirectUri: "http://localhost:3000/api/auth/zoho/callback",
      fetchImpl: mockFetch,
      env: US_ENV,
    });
    assert.equal(res.accessToken, "acc_1");
    assert.equal(res.refreshToken, "ref_1");
    assert.equal(res.apiDomain, "https://www.zohoapis.com");
  });

  await t.test("connect and callback routes reject unauthenticated requests", async () => {
    const connectRes = await connectGet(
      new Request("http://localhost:3000/api/auth/zoho/connect")
    );
    assert.equal(connectRes.status, 401);

    const callbackRes = await callbackGet(
      new Request("http://localhost:3000/api/auth/zoho/callback?code=abc&state=123")
    );
    assert.equal(callbackRes.status, 401);
  });

  await t.test("connect redirects super_admin and callback validates state & errors", async () => {
    const testUser = await prisma.user.create({
      data: {
        email: `zoho-oauth-test-${Date.now()}@buyfacts.com`,
        name: "Zoho OAuth Test Admin",
        passwordHash: "not-used-in-jwt-test",
        role: "super_admin",
        isActive: true,
      },
    });

    const token = await signJWT({
      userId: String(testUser.id),
      email: testUser.email,
      name: testUser.name || "Zoho OAuth Test Admin",
      role: "super_admin",
    });

    const prevClientId = process.env.ZOHO_CLIENT_ID;
    process.env.ZOHO_CLIENT_ID = "test_client_id";
    try {
      const connectRes = await connectGet(
        new Request("http://localhost:3000/api/auth/zoho/connect", {
          headers: { Cookie: `${AUTH_COOKIE_NAME}=${token}` },
        })
      );
      assert.equal(connectRes.status, 307);
      const location = connectRes.headers.get("location") || "";
      assert.ok(location.startsWith("https://accounts.zoho.com/oauth/v2/auth?"));
      const setCookie = connectRes.headers.get("set-cookie") || "";
      assert.ok(setCookie.includes("zoho_oauth_state="));

      const errorRes = await callbackGet(
        new Request("http://localhost:3000/api/auth/zoho/callback?error=access_denied", {
          headers: { Cookie: `${AUTH_COOKIE_NAME}=${token}` },
        })
      );
      assert.equal(errorRes.status, 400);

      const badStateRes = await callbackGet(
        new Request(
          "http://localhost:3000/api/auth/zoho/callback?code=abc&state=wrong",
          {
            headers: {
              Cookie: `${AUTH_COOKIE_NAME}=${token}; zoho_oauth_state=expected`,
            },
          }
        )
      );
      assert.equal(badStateRes.status, 400);
    } finally {
      if (prevClientId === undefined) delete process.env.ZOHO_CLIENT_ID;
      else process.env.ZOHO_CLIENT_ID = prevClientId;
      await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {});
    }
  });

  await t.test("runAfterResponse executes task and captures errors outside Next request scope", async () => {
    let executed = false;
    let capturedErr: unknown = null;

    runAfterResponse(async () => {
      executed = true;
    });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(executed, true);

    runAfterResponse(
      async () => {
        throw new Error("boom");
      },
      (err) => {
        capturedErr = err;
      }
    );
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(capturedErr instanceof Error);
    assert.equal((capturedErr as Error).message, "boom");
  });
});
