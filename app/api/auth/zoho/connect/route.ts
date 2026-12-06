import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireCapability } from "@/lib/auth/middleware";
import {
  buildZohoAuthUrl,
  getZohoRedirectUri,
  ZohoApiError,
} from "@/lib/zoho";

export const ZOHO_OAUTH_STATE_COOKIE = "zoho_oauth_state";

/**
 * Initiates Zoho OAuth 2.0 authorization code flow for a super_admin.
 * Redirects to Zoho Accounts consent screen with CSRF state cookie.
 */
export async function GET(request: Request) {
  const gate = await requireCapability(request, "manage_super_admins");
  if (!gate.ok) return gate.response!;

  try {
    const state = crypto.randomUUID();
    const redirectUri = getZohoRedirectUri(request.url);
    const authUrl = buildZohoAuthUrl({ redirectUri, state });

    const response = NextResponse.redirect(authUrl);
    response.cookies.set(ZOHO_OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/auth/zoho/callback",
      maxAge: 600,
    });
    return response;
  } catch (err) {
    const status = err instanceof ZohoApiError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Failed to initialize Zoho OAuth.";
    return NextResponse.json({ error: message }, { status });
  }
}
