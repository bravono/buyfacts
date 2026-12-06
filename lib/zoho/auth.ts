/**
 * Zoho OAuth 2.0 & Regional Configuration
 *
 * Supports United States data center by default (ZOHO_REGION=us),
 * with optional overrides for other Zoho data centers.
 */

export type ZohoRegion = "us" | "eu" | "in" | "au" | "jp" | "ca" | "sa";

interface ZohoDomainConfig {
  accountsUrl: string;
  apiBaseUrl: string;
}

const ZOHO_REGIONS: Record<ZohoRegion, ZohoDomainConfig> = {
  us: {
    accountsUrl: "https://accounts.zoho.com",
    apiBaseUrl: "https://www.zohoapis.com",
  },
  eu: {
    accountsUrl: "https://accounts.zoho.eu",
    apiBaseUrl: "https://www.zohoapis.eu",
  },
  in: {
    accountsUrl: "https://accounts.zoho.in",
    apiBaseUrl: "https://www.zohoapis.in",
  },
  au: {
    accountsUrl: "https://accounts.zoho.com.au",
    apiBaseUrl: "https://www.zohoapis.com.au",
  },
  jp: {
    accountsUrl: "https://accounts.zoho.jp",
    apiBaseUrl: "https://www.zohoapis.jp",
  },
  ca: {
    accountsUrl: "https://accounts.zohocloud.ca",
    apiBaseUrl: "https://www.zohoapis.ca",
  },
  sa: {
    accountsUrl: "https://accounts.zoho.sa",
    apiBaseUrl: "https://www.zohoapis.sa",
  },
};

export interface ZohoConfig {
  region: ZohoRegion;
  accountsUrl: string;
  apiBaseUrl: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  organizationId: string;
}

export class ZohoApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 500, details?: unknown) {
    super(message);
    this.name = "ZohoApiError";
    this.status = status;
    this.details = details;
  }
}

interface TokenCacheEntry {
  accessToken: string;
  expiresAtMs: number;
  cacheKey: string;
}

let tokenCache: TokenCacheEntry | null = null;

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return !trimmed || trimmed.startsWith("your_") || trimmed.includes("_here");
}

export function getZohoConfig(env: NodeJS.ProcessEnv = process.env): ZohoConfig {
  const rawRegion = (env.ZOHO_REGION || "us").trim().toLowerCase();
  const region: ZohoRegion = rawRegion in ZOHO_REGIONS ? (rawRegion as ZohoRegion) : "us";
  const domains = ZOHO_REGIONS[region];

  return {
    region,
    accountsUrl: domains.accountsUrl,
    apiBaseUrl: domains.apiBaseUrl,
    clientId: (env.ZOHO_CLIENT_ID || "").trim(),
    clientSecret: (env.ZOHO_CLIENT_SECRET || "").trim(),
    refreshToken: (env.ZOHO_REFRESH_TOKEN || "").trim(),
    organizationId: (env.ZOHO_ORGANIZATION_ID || "").trim(),
  };
}

export function isZohoConfigured(
  service: "crm" | "books" = "crm",
  env: NodeJS.ProcessEnv = process.env
): boolean {
  const cfg = getZohoConfig(env);
  const hasOAuth =
    !isPlaceholder(cfg.clientId) &&
    !isPlaceholder(cfg.clientSecret) &&
    !isPlaceholder(cfg.refreshToken);

  if (!hasOAuth) return false;
  if (service === "books") {
    return !isPlaceholder(cfg.organizationId);
  }
  return true;
}

export function clearZohoTokenCache(): void {
  tokenCache = null;
}

export const ZOHO_DEFAULT_SCOPES = [
  "ZohoCRM.modules.leads.ALL",
  "ZohoBooks.contacts.ALL",
  "ZohoBooks.invoices.ALL",
  "ZohoBooks.customerpayments.ALL",
].join(",");

export function getZohoRedirectUri(
  requestUrl: string,
  env: NodeJS.ProcessEnv = process.env
): string {
  const configured = env.ZOHO_REDIRECT_URI;
  if (!isPlaceholder(configured)) {
    return configured!.trim();
  }
  const url = new URL(requestUrl);
  return `${url.origin}/api/auth/zoho/callback`;
}

export function buildZohoAuthUrl(params: {
  redirectUri: string;
  state: string;
  scopes?: string;
  env?: NodeJS.ProcessEnv;
}): string {
  const env = params.env ?? process.env;
  const cfg = getZohoConfig(env);
  if (isPlaceholder(cfg.clientId)) {
    throw new ZohoApiError("ZOHO_CLIENT_ID is not configured.", 500);
  }

  const query = new URLSearchParams({
    scope: params.scopes || ZOHO_DEFAULT_SCOPES,
    client_id: cfg.clientId,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    redirect_uri: params.redirectUri,
    state: params.state,
  });

  return `${cfg.accountsUrl}/oauth/v2/auth?${query.toString()}`;
}

export interface ZohoCodeExchangeResult {
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
  apiDomain?: string;
  tokenType?: string;
}

export async function exchangeZohoAuthorizationCode(params: {
  code: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}): Promise<ZohoCodeExchangeResult> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const env = params.env ?? process.env;
  const cfg = getZohoConfig(env);

  if (isPlaceholder(cfg.clientId) || isPlaceholder(cfg.clientSecret)) {
    throw new ZohoApiError("ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET must be configured.", 500);
  }
  if (!params.code.trim()) {
    throw new ZohoApiError("Authorization code is required.", 400);
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code.trim(),
  });

  const response = await fetchImpl(`${cfg.accountsUrl}/oauth/v2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { raw: rawText };
  }

  if (!response.ok || typeof parsed.access_token !== "string") {
    throw new ZohoApiError(
      `Failed to exchange Zoho authorization code: ${String(parsed.error || response.statusText || response.status)}`,
      response.status || 500,
      parsed
    );
  }

  return {
    accessToken: parsed.access_token,
    refreshToken: typeof parsed.refresh_token === "string" ? parsed.refresh_token : undefined,
    expiresIn: typeof parsed.expires_in === "number" ? parsed.expires_in : 3600,
    apiDomain: typeof parsed.api_domain === "string" ? parsed.api_domain : undefined,
    tokenType: typeof parsed.token_type === "string" ? parsed.token_type : undefined,
  };
}

/**
 * Obtains a valid Zoho OAuth access token using the configured refresh token.
 * Caches the token in memory until 60 seconds before expiration.
 */
export async function getZohoAccessToken(
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  const cfg = getZohoConfig(env);
  if (!isZohoConfigured("crm", env)) {
    throw new ZohoApiError("Zoho OAuth credentials are not configured.", 500);
  }

  const cacheKey = `${cfg.region}:${cfg.clientId}:${cfg.refreshToken.slice(-6)}`;
  const now = Date.now();
  if (tokenCache && tokenCache.cacheKey === cacheKey && tokenCache.expiresAtMs - 60_000 > now) {
    return tokenCache.accessToken;
  }

  const params = new URLSearchParams({
    refresh_token: cfg.refreshToken,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    grant_type: "refresh_token",
  });

  const response = await fetchImpl(`${cfg.accountsUrl}/oauth/v2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  const rawText = await response.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = { raw: rawText };
  }

  if (!response.ok || typeof parsed.access_token !== "string") {
    throw new ZohoApiError(
      `Failed to refresh Zoho access token: ${String(parsed.error || response.statusText || response.status)}`,
      response.status || 500,
      parsed
    );
  }

  const expiresInSec = typeof parsed.expires_in === "number" ? parsed.expires_in : 3600;
  tokenCache = {
    accessToken: parsed.access_token,
    expiresAtMs: now + expiresInSec * 1000,
    cacheKey,
  };

  return parsed.access_token;
}
