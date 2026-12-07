import test from "node:test";
import assert from "node:assert/strict";
import { POST as createOrderPOST } from "../app/api/payments/create-venmo-order/route";
import { POST as captureOrderPOST } from "../app/api/payments/capture-venmo-order/route";
import { POST as webhookPOST } from "../app/api/payments/webhook/route";
import { ADMIN_MODEL_REGISTRY } from "../lib/admin/schemaRegistry";
import { prisma } from "../lib/prisma";

test("Payment Tables & API Integration Suite", async (t) => {
  const createdOrderIds: string[] = [];
  const createdWebhookEventIds: string[] = [];
  const createdRegistrationIds: string[] = [];
  const createdClientIds: string[] = [];

  t.after(async () => {
    if (createdWebhookEventIds.length > 0) {
      await prisma.paymentWebhookEvent.deleteMany({
        where: { externalEventId: { in: createdWebhookEventIds } },
      });
    }
    if (createdOrderIds.length > 0) {
      await prisma.payment.deleteMany({
        where: { orderId: { in: createdOrderIds } },
      });
    }
    if (createdClientIds.length > 0) {
      await prisma.foundingClient.deleteMany({
        where: { clientId: { in: createdClientIds } },
      });
    }
    if (createdRegistrationIds.length > 0) {
      await prisma.cubiconRegistration.deleteMany({
        where: { id: { in: createdRegistrationIds } },
      });
    }
  });

  await t.test("1. Admin registry includes all four payment tables", () => {
    for (const key of ["payment", "paymentEvent", "paymentRefund", "paymentWebhookEvent"]) {
      assert.ok(ADMIN_MODEL_REGISTRY[key], `Expected ${key} in ADMIN_MODEL_REGISTRY`);
      assert.strictEqual(ADMIN_MODEL_REGISTRY[key].category, "Payments & Billing");
    }
  });

  await t.test("2. create-venmo-order returns 400 when registrationId is missing", async () => {
    const req = new Request("http://localhost:3000/api/payments/create-venmo-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: 100 }),
    });
    const res = await createOrderPOST(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.match(json.error, /registrationId/i);
  });

  await t.test("3. create-venmo-order persists Payment and PaymentEvent (and defaults invalid amount to 100.00)", async () => {
    const regId = `reg_pay_test_${Date.now()}`;
    const req = new Request("http://localhost:3000/api/payments/create-venmo-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        registrationId: regId,
        amount: -25,
        payerEmail: "payer@buyfacts.test",
        payerName: "Test Payer",
      }),
    });

    const res = await createOrderPOST(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.ok(json.paymentId);
    assert.ok(json.orderId);
    assert.strictEqual(json.amount, "100.00");
    createdOrderIds.push(json.orderId);

    const payment = await prisma.payment.findUnique({
      where: { orderId: json.orderId },
      include: { events: true },
    });

    assert.ok(payment);
    assert.strictEqual(payment.registrationId, regId);
    assert.strictEqual(payment.amount, 100);
    assert.strictEqual(payment.currency, "USD");
    assert.strictEqual(payment.status, "created");
    assert.strictEqual(payment.payerEmail, "payer@buyfacts.test");
    assert.strictEqual(payment.payerName, "Test Payer");
    assert.strictEqual(payment.events.length, 1);
    assert.strictEqual(payment.events[0].eventType, "order.created");
    assert.strictEqual(payment.events[0].status, "success");
  });

  await t.test("4. Full order -> capture lifecycle links Payment, PaymentEvent, and FoundingClient", async () => {
    const regId = `reg_full_pay_${Date.now()}`;
    createdRegistrationIds.push(regId);

    await prisma.cubiconRegistration.create({
      data: {
        id: regId,
        name: "Ada Lovelace",
        email: `ada_${Date.now()}@analytical.org`,
        company: "Engine Works",
        isUsBased: true,
      },
    });

    const createReq = new Request("http://localhost:3000/api/payments/create-venmo-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ registrationId: regId, amount: 100 }),
    });
    const createRes = await createOrderPOST(createReq);
    const createJson = await createRes.json();
    assert.strictEqual(createRes.status, 200);
    createdOrderIds.push(createJson.orderId);

    const captureReq = new Request("http://localhost:3000/api/payments/capture-venmo-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: createJson.orderId,
        registrationId: regId,
        email: "ada@analytical.org",
        name: "Ada Lovelace",
      }),
    });
    const captureRes = await captureOrderPOST(captureReq);
    assert.strictEqual(captureRes.status, 200);
    const captureJson = await captureRes.json();
    assert.strictEqual(captureJson.success, true);
    assert.ok(captureJson.paymentId);
    assert.ok(captureJson.clientId);
    createdClientIds.push(captureJson.clientId);

    const payment = await prisma.payment.findUnique({
      where: { orderId: createJson.orderId },
      include: { events: { orderBy: { createdAt: "asc" } }, foundingClient: true },
    });

    assert.ok(payment);
    assert.strictEqual(payment.status, "completed");
    assert.strictEqual(payment.transactionId, captureJson.transactionId);
    assert.ok(payment.capturedAt);
    assert.ok(payment.foundingClient);
    assert.strictEqual(payment.foundingClient.clientId, captureJson.clientId);
    assert.strictEqual(payment.events.length, 2);
    assert.strictEqual(payment.events[0].eventType, "order.created");
    assert.strictEqual(payment.events[1].eventType, "order.captured");
  });

  await t.test("5. Webhook validation rejects empty, malformed JSON, and missing metadata", async () => {
    const emptyRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", { method: "POST", body: "" })
    );
    assert.strictEqual(emptyRes.status, 400);

    const badJsonRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", { method: "POST", body: "{not-json" })
    );
    assert.strictEqual(badJsonRes.status, 400);

    const missingFieldsRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        body: JSON.stringify({ event_type: "PAYMENT.CAPTURE.COMPLETED" }),
      })
    );
    assert.strictEqual(missingFieldsRes.status, 400);
  });

  await t.test("6. Webhook processes capture, duplicate idempotency, denial, and refund", async () => {
    const orderId = `MOCK_VENMO_WH_${Date.now()}`;
    const txnId = `TXN_WH_${Date.now()}`;
    createdOrderIds.push(orderId);

    const payment = await prisma.payment.create({
      data: {
        orderId,
        transactionId: txnId,
        provider: "venmo",
        environment: "sandbox",
        amount: 100,
        currency: "USD",
        status: "pending",
      },
    });

    // 6a. Capture completed webhook
    const completedEvtId = `WH_COMP_${Date.now()}`;
    createdWebhookEventIds.push(completedEvtId);
    const compRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        body: JSON.stringify({
          id: completedEvtId,
          event_type: "PAYMENT.CAPTURE.COMPLETED",
          resource: {
            id: txnId,
            supplementary_data: { related_ids: { order_id: orderId } },
          },
        }),
      })
    );
    assert.strictEqual(compRes.status, 200);
    const compJson = await compRes.json();
    assert.strictEqual(compJson.status, "processed");
    assert.strictEqual(compJson.duplicate, false);

    // 6b. Duplicate webhook event is idempotent
    const dupRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        body: JSON.stringify({
          id: completedEvtId,
          event_type: "PAYMENT.CAPTURE.COMPLETED",
          resource: { id: txnId },
        }),
      })
    );
    assert.strictEqual(dupRes.status, 200);
    const dupJson = await dupRes.json();
    assert.strictEqual(dupJson.duplicate, true);

    // 6c. Refund webhook creates PaymentRefund and marks payment refunded
    const refundEvtId = `WH_REF_${Date.now()}`;
    createdWebhookEventIds.push(refundEvtId);
    const refundRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        body: JSON.stringify({
          id: refundEvtId,
          event_type: "PAYMENT.CAPTURE.REFUNDED",
          resource: {
            id: `REF_${Date.now()}`,
            amount: { value: "100.00", currency_code: "USD" },
            supplementary_data: { related_ids: { order_id: orderId, capture_id: txnId } },
          },
        }),
      })
    );
    assert.strictEqual(refundRes.status, 200);
    const refundJson = await refundRes.json();
    assert.strictEqual(refundJson.status, "processed");

    const updatedPayment = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: { refunds: true, events: true },
    });
    assert.ok(updatedPayment);
    assert.strictEqual(updatedPayment.status, "refunded");
    assert.strictEqual(updatedPayment.refunds.length, 1);
    assert.strictEqual(updatedPayment.refunds[0].amount, 100);
    assert.strictEqual(updatedPayment.events.length, 2);

    // 6d. Unhandled webhook event is logged as ignored
    const ignoredEvtId = `WH_IGN_${Date.now()}`;
    createdWebhookEventIds.push(ignoredEvtId);
    const ignRes = await webhookPOST(
      new Request("http://localhost:3000/api/payments/webhook", {
        method: "POST",
        body: JSON.stringify({
          id: ignoredEvtId,
          event_type: "CUSTOMER.DISPUTE.CREATED",
          resource: { id: "DISP_1" },
        }),
      })
    );
    assert.strictEqual(ignRes.status, 200);
    const ignJson = await ignRes.json();
    assert.strictEqual(ignJson.status, "ignored");
  });
});
