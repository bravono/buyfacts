import {
  getZohoAccessToken,
  getZohoConfig,
  isZohoConfigured,
  ZohoApiError,
} from "./auth";
import { splitPersonName, type ZohoRequestOptions } from "./crm";

export interface ZohoBooksCustomerInput {
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  company?: string;
}

export interface ZohoBooksInvoiceLineItem {
  name: string;
  description?: string;
  rate: number;
  quantity?: number;
}

export interface ZohoBooksInvoiceInput {
  customer: ZohoBooksCustomerInput;
  lineItems: ZohoBooksInvoiceLineItem[];
  referenceNumber?: string;
  date?: string;
  notes?: string;
  recordPayment?: {
    amount: number;
    paymentMode?: string;
    referenceNumber?: string;
    date?: string;
  };
}

export interface ZohoBooksSyncResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  customerId?: string;
  invoiceId?: string;
  invoiceNumber?: string;
  paymentId?: string;
  error?: string;
}

async function booksRequest(
  path: string,
  init: RequestInit,
  options: ZohoRequestOptions = {}
): Promise<Record<string, unknown>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;
  const cfg = getZohoConfig(env);
  const accessToken = await getZohoAccessToken(fetchImpl, env);

  const separator = path.includes("?") ? "&" : "?";
  const url = `${cfg.apiBaseUrl}/books/v3${path}${separator}organization_id=${encodeURIComponent(cfg.organizationId)}`;

  const response = await fetchImpl(url, {
    ...init,
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { raw: rawText };
  }

  if (!response.ok || (typeof parsed.code === "number" && parsed.code !== 0)) {
    throw new ZohoApiError(
      `Zoho Books API error (${path}): ${String(parsed.message || response.statusText || response.status)}`,
      response.status || 500,
      parsed
    );
  }

  return parsed;
}

/**
 * Finds an existing Zoho Books customer by email, or creates a new one if not found.
 */
export async function findOrCreateZohoBooksCustomer(
  input: ZohoBooksCustomerInput,
  options: ZohoRequestOptions = {}
): Promise<{ customerId: string; created: boolean }> {
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new ZohoApiError("Email is required for Zoho Books customer lookup/creation.", 400);
  }

  const searchRes = await booksRequest(
    `/contacts?email=${encodeURIComponent(cleanEmail)}`,
    { method: "GET" },
    options
  );

  const contacts = Array.isArray(searchRes.contacts)
    ? (searchRes.contacts as Array<Record<string, unknown>>)
    : [];

  if (contacts.length > 0 && contacts[0].contact_id) {
    return {
      customerId: String(contacts[0].contact_id),
      created: false,
    };
  }

  const { firstName, lastName } = splitPersonName(input);
  const displayName =
    (input.company || "").trim() ||
    (input.name || "").trim() ||
    `${firstName} ${lastName}`.trim() ||
    cleanEmail;

  const payload: Record<string, unknown> = {
    contact_name: displayName,
    contact_type: "customer",
    contact_persons: [
      {
        first_name: firstName || lastName,
        last_name: lastName,
        email: cleanEmail,
        is_primary_contact: true,
      },
    ],
  };

  if (input.company?.trim()) {
    payload.company_name = input.company.trim();
  }

  const createRes = await booksRequest(
    "/contacts",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    options
  );

  const contact = (createRes.contact || {}) as Record<string, unknown>;
  if (!contact.contact_id) {
    throw new ZohoApiError("Zoho Books did not return a contact_id when creating customer.", 500, createRes);
  }

  return {
    customerId: String(contact.contact_id),
    created: true,
  };
}

/**
 * Creates an invoice in Zoho Books (and optionally records a customer payment against it).
 */
export async function createZohoBooksInvoice(
  input: ZohoBooksInvoiceInput,
  options: ZohoRequestOptions = {}
): Promise<{
  customerId: string;
  invoiceId: string;
  invoiceNumber?: string;
  paymentId?: string;
}> {
  if (!input.lineItems || input.lineItems.length === 0) {
    throw new ZohoApiError("At least one line item is required to create a Zoho Books invoice.", 400);
  }

  const { customerId } = await findOrCreateZohoBooksCustomer(input.customer, options);
  const todayIso = (input.date || new Date().toISOString().slice(0, 10)).slice(0, 10);

  const invoicePayload: Record<string, unknown> = {
    customer_id: customerId,
    date: todayIso,
    line_items: input.lineItems.map((item) => ({
      name: item.name,
      description: item.description || "",
      rate: item.rate,
      quantity: item.quantity ?? 1,
    })),
  };

  if (input.referenceNumber) {
    invoicePayload.reference_number = input.referenceNumber;
  }
  if (input.notes) {
    invoicePayload.notes = input.notes;
  }

  const invoiceRes = await booksRequest(
    "/invoices",
    {
      method: "POST",
      body: JSON.stringify(invoicePayload),
    },
    options
  );

  const invoice = (invoiceRes.invoice || {}) as Record<string, unknown>;
  const invoiceId = String(invoice.invoice_id || "");
  if (!invoiceId) {
    throw new ZohoApiError("Zoho Books did not return an invoice_id.", 500, invoiceRes);
  }

  const invoiceNumber = invoice.invoice_number ? String(invoice.invoice_number) : undefined;
  let paymentId: string | undefined;

  if (input.recordPayment && input.recordPayment.amount > 0) {
    const paymentPayload: Record<string, unknown> = {
      customer_id: customerId,
      payment_mode: input.recordPayment.paymentMode || "Online Payment",
      amount: input.recordPayment.amount,
      date: (input.recordPayment.date || todayIso).slice(0, 10),
      reference_number: input.recordPayment.referenceNumber || input.referenceNumber || "",
      invoices: [
        {
          invoice_id: invoiceId,
          amount_applied: input.recordPayment.amount,
        },
      ],
    };

    const paymentRes = await booksRequest(
      "/customerpayments",
      {
        method: "POST",
        body: JSON.stringify(paymentPayload),
      },
      options
    );
    const payment = (paymentRes.payment || {}) as Record<string, unknown>;
    if (payment.payment_id) {
      paymentId = String(payment.payment_id);
    }
  }

  return {
    customerId,
    invoiceId,
    invoiceNumber,
    paymentId,
  };
}

/**
 * Non-throwing wrapper for route handlers: skips gracefully when Zoho Books is not configured.
 */
export async function syncInvoiceToZohoBooks(
  input: ZohoBooksInvoiceInput,
  options: ZohoRequestOptions = {}
): Promise<ZohoBooksSyncResult> {
  const env = options.env ?? process.env;
  if (!isZohoConfigured("books", env)) {
    return {
      ok: true,
      skipped: true,
      reason: "Zoho Books credentials are not configured.",
    };
  }

  try {
    const result = await createZohoBooksInvoice(input, options);
    return {
      ok: true,
      ...result,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Zoho Books error";
    console.error("[Zoho Books Sync Error]:", message);
    return {
      ok: false,
      error: message,
    };
  }
}
