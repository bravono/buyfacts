import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { registrationId, amount = 100.00, payerEmail, payerName } = body;

    if (!registrationId) {
      return NextResponse.json(
        { error: "Validation Error: registrationId is required." },
        { status: 400 }
      );
    }

    const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
    const mode = process.env.PAYPAL_MODE === "live" ? "live" : "sandbox";

    const baseApi = mode === "live"
      ? "https://api-m.paypal.com"
      : "https://api-m.sandbox.paypal.com";

    const chargeAmountNum = Number(amount) > 0 ? Number(Number(amount).toFixed(2)) : 100.00;
    const chargeAmount = chargeAmountNum.toFixed(2);
    const description = "BuyFacts Cubicon Founding Client Fee ($100 One-time)";

    let orderId: string;
    let approveUrl: string | null = null;

    const reqOrigin = request.headers.get("origin") || request.headers.get("referer")?.replace(/\/$/, "") || "http://localhost:3000";
    const returnUrl = `${reqOrigin}/payment`;
    const cancelUrl = `${reqOrigin}/payment?status=cancelled`;

    if (clientId && clientSecret && !clientId.startsWith("sb_your_")) {
      const authHeader = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      const tokenResponse = await fetch(`${baseApi}/v1/oauth2/token`, {
        method: "POST",
        headers: {
          "Authorization": `Basic ${authHeader}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
      });

      if (!tokenResponse.ok) {
        throw new Error(`Failed to obtain PayPal OAuth token: ${tokenResponse.statusText}`);
      }

      const tokenData = await tokenResponse.json();
      const accessToken = tokenData.access_token;

      const orderResponse = await fetch(`${baseApi}/v2/checkout/orders`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          intent: "CAPTURE",
          purchase_units: [
            {
              reference_id: registrationId,
              description: "BuyFacts Cubicon Founding Client Fee ($100 One-time)",
              custom_id: registrationId,
              amount: {
                currency_code: "USD",
                value: chargeAmount,
              },
            },
          ],
          payment_source: {
            venmo: {
              experience_context: {
                brand_name: "BuyFacts Cubicon",
                shipping_preference: "NO_SHIPPING",
                user_action: "PAY_NOW",
                return_url: returnUrl,
                cancel_url: cancelUrl,
              },
            },
          },
        }),
      });

      if (!orderResponse.ok) {
        const errDetails = await orderResponse.text();
        console.error("[PayPal API Error]", errDetails);
        throw new Error(`PayPal Order creation failed: ${orderResponse.statusText}`);
      }

      const orderData = await orderResponse.json();
      orderId = orderData.id;
      approveUrl = orderData.links?.find((l: any) => l.rel === "payer-action" || l.rel === "approve")?.href || null;
    } else {
      orderId = `MOCK_VENMO_ORDER_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
      console.log(`[Venmo Order API] Created fallback order ID: ${orderId} for registration ${registrationId}`);
    }

    const payment = await prisma.payment.create({
      data: {
        registrationId: String(registrationId),
        provider: "venmo",
        environment: mode,
        orderId,
        amount: chargeAmountNum,
        currency: "USD",
        status: "created",
        payerEmail: payerEmail ? String(payerEmail).trim() : null,
        payerName: payerName ? String(payerName).trim() : null,
        description,
      },
    });

    await prisma.paymentEvent.create({
      data: {
        paymentId: payment.id,
        orderId,
        eventType: "order.created",
        status: "success",
        provider: "venmo",
        message: `Created ${mode} Venmo order for ${chargeAmount} USD`,
        payload: JSON.stringify({
          registrationId,
          environment: mode,
          amount: chargeAmount,
          currency: "USD",
          hasApproveUrl: Boolean(approveUrl),
        }),
      },
    });

    return NextResponse.json({
      success: true,
      paymentId: payment.id,
      orderId,
      approveUrl,
      amount: chargeAmount,
      currency: "USD",
    });

  } catch (error: any) {
    console.error("[Venmo Create Order API Error]", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create Venmo payment order." },
      { status: 500 }
    );
  }
}
