import { NextResponse } from "next/server";
import { requireCapability } from "@/lib/auth/middleware";
import {
  exchangeZohoAuthorizationCode,
  getZohoConfig,
  getZohoRedirectUri,
  ZohoApiError,
} from "@/lib/zoho";
import { ZOHO_OAUTH_STATE_COOKIE } from "../connect/route";

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * Handles Zoho OAuth 2.0 callback for a super_admin.
 * Verifies CSRF state, exchanges the authorization code for tokens,
 * and returns the refresh_token so it can be stored in ZOHO_REFRESH_TOKEN.
 */
export async function GET(request: Request) {
  const gate = await requireCapability(request, "manage_super_admins");
  if (!gate.ok) return gate.response!;

  const url = new URL(request.url);
  const zohoError = url.searchParams.get("error");
  if (zohoError) {
    return NextResponse.json(
      {
        error: `Zoho authorization failed: ${zohoError}`,
        description: url.searchParams.get("error_description") || undefined,
      },
      { status: 400 }
    );
  }

  const code = url.searchParams.get("code")?.trim() || "";
  const state = url.searchParams.get("state")?.trim() || "";
  const expectedState = parseCookieValue(
    request.headers.get("cookie"),
    ZOHO_OAUTH_STATE_COOKIE
  );

  if (!code) {
    return NextResponse.json(
      { error: "Missing authorization code from Zoho callback." },
      { status: 400 }
    );
  }

  if (!state || !expectedState || state !== expectedState) {
    return NextResponse.json(
      { error: "Invalid or expired OAuth state parameter." },
      { status: 400 }
    );
  }

  try {
    const redirectUri = getZohoRedirectUri(request.url);
    const tokens = await exchangeZohoAuthorizationCode({
      code,
      redirectUri,
    });
    const cfg = getZohoConfig();

    const response = NextResponse.json({
      success: true,
      region: cfg.region,
      apiDomain: tokens.apiDomain,
      expiresIn: tokens.expiresIn,
      refreshToken: tokens.refreshToken || null,
      note: tokens.refreshToken
        ? "Save refreshToken in your environment as ZOHO_REFRESH_TOKEN."
        : "No refresh_token was returned by Zoho. Re-authorize via /api/auth/zoho/connect with prompt=consent or revoke prior app access in Zoho Accounts.",
    });

    response.cookies.set(ZOHO_OAUTH_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/auth/zoho/callback",
      maxAge: 0,
    });

    return response;
  } catch (err) {
    const status = err instanceof ZohoApiError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Failed to exchange Zoho authorization code.";
    return NextResponse.json({ error: message }, { status });
  }
}
