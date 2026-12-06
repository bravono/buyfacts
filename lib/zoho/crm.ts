import {
  getZohoAccessToken,
  getZohoConfig,
  isZohoConfigured,
  ZohoApiError,
} from "./auth";

export interface ZohoLeadInput {
  email: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  company?: string;
  phone?: string;
  leadSource?: string;
  description?: string;
  interest?: string;
}

export interface ZohoCrmSyncResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  leadId?: string;
  action?: string;
  error?: string;
}

export interface ZohoRequestOptions {
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}

/**
 * Splits a full name into Zoho CRM First_Name and Last_Name fields.
 * Zoho CRM requires Last_Name on every Lead record.
 */
export function splitPersonName(input: {
  name?: string;
  firstName?: string;
  lastName?: string;
}): { firstName: string; lastName: string } {
  const explicitFirst = (input.firstName || "").trim();
  const explicitLast = (input.lastName || "").trim();
  if (explicitFirst || explicitLast) {
    return {
      firstName: explicitFirst,
      lastName: explicitLast || explicitFirst || "Unknown",
    };
  }

  const full = (input.name || "").trim();
  if (!full) {
    return { firstName: "", lastName: "Unknown" };
  }

  const parts = full.split(/\s+/);
  if (parts.length === 1) {
    return { firstName: "", lastName: parts[0] };
  }

  return {
    firstName: parts.slice(0, -1).join(" "),
    lastName: parts[parts.length - 1],
  };
}

/**
 * Upserts a Lead in Zoho CRM v8 using Email as the duplicate-check field.
 */
export async function upsertZohoLead(
  input: ZohoLeadInput,
  options: ZohoRequestOptions = {}
): Promise<{ leadId: string; action: string }> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const env = options.env ?? process.env;

  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail) {
    throw new ZohoApiError("Email is required to upsert a Zoho CRM lead.", 400);
  }

  const cfg = getZohoConfig(env);
  const accessToken = await getZohoAccessToken(fetchImpl, env);
  const { firstName, lastName } = splitPersonName(input);

  const descriptionParts: string[] = [];
  if (input.interest) {
    descriptionParts.push(`Interest: ${input.interest.trim()}`);
  }
  if (input.description) {
    descriptionParts.push(input.description.trim());
  }

  const leadRecord: Record<string, unknown> = {
    Email: cleanEmail,
    Last_Name: lastName,
    Lead_Source: (input.leadSource || "BuyFacts Website").trim(),
  };

  if (firstName) leadRecord.First_Name = firstName;
  if (input.company?.trim()) leadRecord.Company = input.company.trim();
  if (input.phone?.trim()) leadRecord.Phone = input.phone.trim();
  if (descriptionParts.length > 0) {
    leadRecord.Description = descriptionParts.join("\n");
  }

  const response = await fetchImpl(`${cfg.apiBaseUrl}/crm/v8/Leads/upsert`, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      data: [leadRecord],
      duplicate_check_fields: ["Email"],
    }),
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { raw: rawText };
  }

  const firstResult = Array.isArray(parsed.data)
    ? (parsed.data[0] as Record<string, unknown> | undefined)
    : undefined;

  if (!response.ok || firstResult?.status === "error") {
    throw new ZohoApiError(
      `Zoho CRM lead upsert failed: ${String(firstResult?.message || parsed.message || response.statusText || response.status)}`,
      response.status || 500,
      parsed
    );
  }

  const details = (firstResult?.details || {}) as Record<string, unknown>;
  return {
    leadId: String(details.id || ""),
    action: String(firstResult?.action || "upsert"),
  };
}

/**
 * Non-throwing wrapper for route handlers: skips gracefully when Zoho is not configured
 * and logs/returns errors without breaking primary user-facing flows.
 */
export async function syncLeadToZohoCrm(
  input: ZohoLeadInput,
  options: ZohoRequestOptions = {}
): Promise<ZohoCrmSyncResult> {
  const env = options.env ?? process.env;
  if (!isZohoConfigured("crm", env)) {
    return {
      ok: true,
      skipped: true,
      reason: "Zoho CRM credentials are not configured.",
    };
  }

  try {
    const result = await upsertZohoLead(input, options);
    return {
      ok: true,
      leadId: result.leadId,
      action: result.action,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown Zoho CRM error";
    console.error("[Zoho CRM Sync Error]:", message);
    return {
      ok: false,
      error: message,
    };
  }
}
