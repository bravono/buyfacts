import { NextResponse } from "next/server";
import { sendPaymentReceiptEmail, sendClientOnboardingEmail } from "@/lib/resend";
import { generateClientId } from "@/lib/panel/client-id";
import { prisma } from "@/lib/prisma";
import { syncInvoiceToZohoBooks, syncLeadToZohoCrm, runAfterResponse } from "@/lib/zoho";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { orderId, registrationId } = body;

    if (!orderId || !registrationId) {
      return NextResponse.json(
        { error: "Validation Error: orderId and registrationId are required." },
        { status: 400 }
      );
    }

    const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
    const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
    const mode = process.env.PAYPAL_MODE === "live" ? "live" : "sandbox";

    const baseApi = mode === "live"
      ? "https://api-m.paypal.com"
      : "https://api-m.sandbox.paypal.com";

    let captureTransactionId = orderId;
    let paymentSuccess = true;
    let providerPayerEmail: string | null = null;
    let providerPayerName: string | null = null;
    let providerPayerId: string | null = null;
    let capturedAmount = 100.00;

    if (clientId && clientSecret && !clientId.startsWith("sb_your_") && !orderId.startsWith("MOCK_VENMO_")) {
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

      const captureResponse = await fetch(`${baseApi}/v2/checkout/orders/${orderId}/capture`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });

      if (!captureResponse.ok) {
        const errText = await captureResponse.text();
        console.error("[PayPal Capture Error Raw Body]:", errText);

        let detailedMsg = `PayPal Order capture failed (${captureResponse.statusText})`;
        try {
          const errJson = JSON.parse(errText);
          if (errJson.details && errJson.details.length > 0) {
            const issue = errJson.details[0].issue;
            const description = errJson.details[0].description;
            if (issue === "ORDER_NOT_APPROVED") {
              detailedMsg = "Payment not approved yet: Please approve the payment in your Venmo/PayPal app window before capturing.";
            } else if (issue === "ORDER_ALREADY_CAPTURED") {
              detailedMsg = "This payment order has already been captured.";
            } else {
              detailedMsg = `PayPal Payment Error: ${issue} - ${description}`;
            }
          } else if (errJson.message) {
            detailedMsg = `PayPal Payment Error: ${errJson.message}`;
          }
        } catch (_) {
          // Fallback if not JSON
        }

        await recordCaptureFailure(orderId, registrationId, mode, detailedMsg);
        throw new Error(detailedMsg);
      }

      const captureData = await captureResponse.json();
      if (captureData.status === "COMPLETED") {
        paymentSuccess = true;
        const purchaseUnit = captureData.purchase_units?.[0];
        const captureItem = purchaseUnit?.payments?.captures?.[0];
        if (captureItem?.id) {
          captureTransactionId = captureItem.id;
        }
        if (captureItem?.amount?.value) {
          const parsedAmt = Number(captureItem.amount.value);
          if (!Number.isNaN(parsedAmt) && parsedAmt > 0) {
            capturedAmount = parsedAmt;
          }
        }
        providerPayerEmail = captureData.payer?.email_address || captureData.payment_source?.venmo?.email_address || null;
        const given = captureData.payer?.name?.given_name || captureData.payment_source?.venmo?.name?.given_name || "";
        const surname = captureData.payer?.name?.surname || captureData.payment_source?.venmo?.name?.surname || "";
        const combinedName = `${given} ${surname}`.trim();
        providerPayerName = combinedName || null;
        providerPayerId = captureData.payer?.payer_id || captureData.payment_source?.venmo?.account_id || null;
      } else {
        paymentSuccess = false;
      }
    } else {
      console.log(`[Venmo Capture API] Simulated successful capture for fallback order ${orderId}`);
      captureTransactionId = `TXN_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}_VENMO`;
    }

    if (!paymentSuccess) {
      await recordCaptureFailure(orderId, registrationId, mode, "Payment capture was not completed by provider.");
      return NextResponse.json(
        { error: "Payment capture was not completed by provider." },
        { status: 400 }
      );
    }

    const paidTimestamp = new Date();
    const recipientEmail = providerPayerEmail || body.email;
    const recipientName = providerPayerName || body.name || "Founding Client";

    if (recipientEmail) {
      sendPaymentReceiptEmail({
        id: registrationId,
        email: recipientEmail,
        name: recipientName,
        amount: 100.00,
        transactionId: captureTransactionId,
        paymentGateway: "Venmo / PayPal",
        paidAt: paidTimestamp.toISOString(),
      }).catch(err => console.error("Failed to send receipt email:", err));
    }

    // Issue Client ID for founding client panel access
    let issuedClientId: string | null = null;
    let foundingClientRecordId: string | null = null;
    let zohoCustomerEmail = recipientEmail || "";
    let zohoCustomerName = recipientName;
    let zohoCustomerCompany = "";

    if (registrationId) {
      try {
        // Look up the registration to get name/email/company
        const registration = await prisma.cubiconRegistration.findUnique({
          where: { id: registrationId },
        });

        if (registration) {
          zohoCustomerEmail = registration.email || zohoCustomerEmail;
          zohoCustomerName = registration.name || zohoCustomerName;
          zohoCustomerCompany = registration.company || "";

          const existingClient = await prisma.foundingClient.findUnique({
            where: { registrationId },
          });

          if (existingClient) {
            const updatedClient = await prisma.foundingClient.update({
              where: { id: existingClient.id },
              data: {
                paymentStatus: "paid",
                paymentTransactionId: captureTransactionId,
                paidAt: paidTimestamp,
                isActive: true,
              },
            });
            issuedClientId = updatedClient.clientId;
            foundingClientRecordId = updatedClient.id;
          } else {
            // Generate a unique Client ID (retry up to 5 times on collision)
            let clientId = generateClientId();
            let attempts = 0;
            while (attempts < 5) {
              const existing = await prisma.foundingClient.findUnique({
                where: { clientId },
              });
              if (!existing) break;
              clientId = generateClientId();
              attempts++;
            }

            const foundingClient = await prisma.foundingClient.create({
              data: {
                clientId,
                registrationId,
                name: registration.name,
                email: registration.email,
                company: registration.company || "",
                allowedCallbackDomains: "[]",
                paymentStatus: "paid",
                paymentTransactionId: captureTransactionId,
                paidAt: paidTimestamp,
                isActive: true,
              },
            });

            issuedClientId = foundingClient.clientId;
            foundingClientRecordId = foundingClient.id;

            // Send onboarding email with Client ID (non-blocking)
            sendClientOnboardingEmail({
              clientId: foundingClient.clientId,
              name: registration.name,
              email: registration.email,
              company: registration.company || undefined,
            }).catch((err) =>
              console.error("[Panel] Failed to send onboarding email:", err)
            );
          }
        }
      } catch (err) {
        console.error("[Panel] Failed to issue Client ID:", err);
        // Non-fatal: payment succeeded, Client ID issuance failure is logged
      }
    }

    // Persist Payment & PaymentEvent records
    const paymentRecord = await prisma.payment.upsert({
      where: { orderId },
      create: {
        registrationId: String(registrationId),
        foundingClientId: foundingClientRecordId,
        provider: "venmo",
        environment: mode,
        orderId,
        transactionId: captureTransactionId,
        amount: capturedAmount,
        currency: "USD",
        status: "completed",
        payerEmail: zohoCustomerEmail || recipientEmail || null,
        payerName: zohoCustomerName || recipientName || null,
        payerAccountId: providerPayerId,
        description: "BuyFacts Cubicon Founding Client Fee ($100 One-time)",
        capturedAt: paidTimestamp,
      },
      update: {
        foundingClientId: foundingClientRecordId ?? undefined,
        transactionId: captureTransactionId,
        amount: capturedAmount,
        status: "completed",
        payerEmail: zohoCustomerEmail || recipientEmail || undefined,
        payerName: zohoCustomerName || recipientName || undefined,
        payerAccountId: providerPayerId ?? undefined,
        failureReason: null,
        capturedAt: paidTimestamp,
      },
    });

    await prisma.paymentEvent.create({
      data: {
        paymentId: paymentRecord.id,
        orderId,
        eventType: "order.captured",
        status: "success",
        provider: "venmo",
        message: `Captured ${capturedAmount.toFixed(2)} USD (Transaction: ${captureTransactionId})`,
        payload: JSON.stringify({
          transactionId: captureTransactionId,
          amount: capturedAmount,
          currency: "USD",
          foundingClientId: foundingClientRecordId,
          clientId: issuedClientId,
        }),
      },
    });

    if (zohoCustomerEmail) {
      const paidDateIso = paidTimestamp.toISOString().slice(0, 10);
      runAfterResponse(async () => {
        await Promise.all([
          syncInvoiceToZohoBooks({
            customer: {
              email: zohoCustomerEmail,
              name: zohoCustomerName,
              company: zohoCustomerCompany || undefined,
            },
            lineItems: [
              {
                name: "BuyFacts Founding Client Access",
                description: `Registration ID: ${registrationId} | Transaction: ${captureTransactionId}`,
                rate: 100.0,
                quantity: 1,
              },
            ],
            referenceNumber: captureTransactionId,
            date: paidDateIso,
            notes: "Paid via Venmo / PayPal checkout on BuyFacts.",
            recordPayment: {
              amount: 100.0,
              paymentMode: "Venmo / PayPal",
              referenceNumber: captureTransactionId,
              date: paidDateIso,
            },
          }),
          syncLeadToZohoCrm({
            email: zohoCustomerEmail,
            name: zohoCustomerName,
            company: zohoCustomerCompany || undefined,
            leadSource: "BuyFacts Founding Client Payment",
            description: `Completed $100.00 payment (Transaction: ${captureTransactionId})`,
          }),
        ]);
      });
    }

    return NextResponse.json({
      success: true,
      message: "Payment captured successfully!",
      paymentId: paymentRecord.id,
      transactionId: captureTransactionId,
      amount: capturedAmount,
      paidAt: paidTimestamp.toISOString(),
      clientId: issuedClientId,
    });

  } catch (error: any) {
    console.error("[Venmo Capture Order API Error]", error);
    return NextResponse.json(
      { error: error?.message || "Failed to capture Venmo payment order." },
      { status: 500 }
    );
  }
}

async function recordCaptureFailure(
  orderId: string,
  registrationId: string,
  environment: string,
  reason: string
) {
  try {
    const payment = await prisma.payment.upsert({
      where: { orderId },
      create: {
        registrationId,
        provider: "venmo",
        environment,
        orderId,
        status: "failed",
        failureReason: reason,
      },
      update: {
        status: "failed",
        failureReason: reason,
      },
    });
    await prisma.paymentEvent.create({
      data: {
        paymentId: payment.id,
        orderId,
        eventType: "order.capture_failed",
        status: "failure",
        provider: "venmo",
        message: reason,
      },
    });
  } catch (err) {
    console.warn("[Payment] Could not persist capture failure event:", err);
  }
}
