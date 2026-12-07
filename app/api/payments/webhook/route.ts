import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface PayPalWebhookPayload {
  id?: string;
  event_type?: string;
  resource?: {
    id?: string;
    status?: string;
    amount?: { value?: string; currency_code?: string };
    supplementary_data?: {
      related_ids?: {
        order_id?: string;
        capture_id?: string;
      };
    };
  };
}

/**
 * Idempotent PayPal / Venmo Webhook Handler
 * Persists every incoming webhook to PaymentWebhookEvent and reconciles
 * Payment, PaymentEvent, and PaymentRefund records.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    if (!rawBody) {
      return NextResponse.json(
        { error: "Empty webhook payload." },
        { status: 400 }
      );
    }

    let payload: PayPalWebhookPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON webhook payload." },
        { status: 400 }
      );
    }

    const externalEventId = payload.id;
    const eventType = payload.event_type;

    if (!externalEventId || !eventType) {
      return NextResponse.json(
        { error: "Webhook payload missing required id or event_type." },
        { status: 400 }
      );
    }

    // Idempotency check
    const existingWebhook = await prisma.paymentWebhookEvent.findUnique({
      where: { externalEventId },
    });

    if (existingWebhook) {
      return NextResponse.json({
        received: true,
        duplicate: true,
        webhookEventId: existingWebhook.id,
      });
    }

    const relatedIds = payload.resource?.supplementary_data?.related_ids;
    const orderId = relatedIds?.order_id || null;
    const resourceId = payload.resource?.id || null;
    const transactionId =
      eventType === "PAYMENT.CAPTURE.REFUNDED"
        ? relatedIds?.capture_id || null
        : resourceId;

    const webhookRecord = await prisma.paymentWebhookEvent.create({
      data: {
        provider: "paypal",
        externalEventId,
        eventType,
        orderId,
        transactionId,
        status: "received",
        payload: rawBody,
      },
    });

    let finalStatus: "processed" | "ignored" | "failed" = "ignored";
    let errorMessage: string | null = null;

    try {
      const payment = await findMatchingPayment(orderId, transactionId);

      if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
        if (payment) {
          await prisma.payment.update({
            where: { id: payment.id },
            data: {
              status: "completed",
              transactionId: transactionId || payment.transactionId,
              capturedAt: payment.capturedAt || new Date(),
              failureReason: null,
            },
          });
          await prisma.paymentEvent.create({
            data: {
              paymentId: payment.id,
              orderId: payment.orderId,
              eventType: "webhook.capture_completed",
              status: "success",
              provider: payment.provider,
              message: `Webhook ${externalEventId} confirmed capture`,
              payload: rawBody,
            },
          });
          finalStatus = "processed";
        }
      } else if (
        eventType === "PAYMENT.CAPTURE.DENIED" ||
        eventType === "PAYMENT.CAPTURE.DECLINED"
      ) {
        if (payment) {
          const reason = `Provider webhook ${eventType}`;
          await prisma.payment.update({
            where: { id: payment.id },
            data: {
              status: "failed",
              failureReason: reason,
            },
          });
          await prisma.paymentEvent.create({
            data: {
              paymentId: payment.id,
              orderId: payment.orderId,
              eventType: "webhook.capture_failed",
              status: "failure",
              provider: payment.provider,
              message: reason,
              payload: rawBody,
            },
          });
          finalStatus = "processed";
        }
      } else if (eventType === "PAYMENT.CAPTURE.REFUNDED") {
        if (payment) {
          const refundAmount = Number(payload.resource?.amount?.value) || payment.amount;
          const refundCurrency = payload.resource?.amount?.currency_code || payment.currency;
          const externalRefundId = resourceId || `WEBHOOK_REFUND_${externalEventId}`;

          await prisma.paymentRefund.upsert({
            where: { refundId: externalRefundId },
            create: {
              paymentId: payment.id,
              refundId: externalRefundId,
              amount: refundAmount,
              currency: refundCurrency,
              reason: "Webhook refund notification",
              status: "completed",
              initiatedBy: "webhook",
              processedAt: new Date(),
            },
            update: {
              status: "completed",
              processedAt: new Date(),
            },
          });

          await prisma.payment.update({
            where: { id: payment.id },
            data: { status: "refunded" },
          });

          await prisma.paymentEvent.create({
            data: {
              paymentId: payment.id,
              orderId: payment.orderId,
              eventType: "webhook.refund_completed",
              status: "success",
              provider: payment.provider,
              message: `Refunded ${refundAmount.toFixed(2)} ${refundCurrency}`,
              payload: rawBody,
            },
          });
          finalStatus = "processed";
        }
      }
    } catch (procErr: any) {
      finalStatus = "failed";
      errorMessage = procErr?.message || "Failed to process webhook event.";
    }

    await prisma.paymentWebhookEvent.update({
      where: { id: webhookRecord.id },
      data: {
        status: finalStatus,
        errorMessage,
        processedAt: new Date(),
      },
    });

    return NextResponse.json({
      received: true,
      duplicate: false,
      webhookEventId: webhookRecord.id,
      status: finalStatus,
    });
  } catch (error: any) {
    console.error("[Payment Webhook API Error]", error);
    return NextResponse.json(
      { error: error?.message || "Failed to process payment webhook." },
      { status: 500 }
    );
  }
}

async function findMatchingPayment(
  orderId: string | null,
  transactionId: string | null
) {
  if (orderId) {
    const byOrder = await prisma.payment.findUnique({ where: { orderId } });
    if (byOrder) return byOrder;
  }
  if (transactionId) {
    const byTxn = await prisma.payment.findUnique({ where: { transactionId } });
    if (byTxn) return byTxn;
  }
  return null;
}
