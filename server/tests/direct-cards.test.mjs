import { authFixture } from "./auth-fixture.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { Agent, setup } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { cardDesignWithNote, createDesign } from "../../src/modules/design/contracts.ts";
import { DirectService } from "../direct-service.mjs";
import { SmsProvider, smsOptions } from "../sms-provider.mjs";
import { SqliteReviewRepository } from "../adapters/sqlite.mjs";
async function verified(agent, phone = "+12025550121") {
  assert.equal((await agent.call("/api/direct/session")).status, 200);
  const v = await agent.call("/api/direct/verification", "POST", {
    phone,
    smsConsent: true,
  });
  assert.equal(v.status, 200, JSON.stringify(v.data));
  const out = await agent.call("/api/direct/outbox");
  const code = out.data.messages
    .find((m) => m.kind === "verification")
    .body.match(/code: (\d{6})/)[1];
  assert.equal(
    (
      await agent.call("/api/direct/verification/confirm", "POST", {
        challengeId: v.data.challengeId,
        code,
      })
    ).status,
    200,
  );
  return { challengeId: v.data.challengeId, code };
}
const payload = (extra = {}) => ({
  requestKey: crypto.randomUUID(),
  sender: { name: "Alex Sender", email: "alex@example.test" },
  recipient: { name: "Sam Recipient", phone: "+12025550122" },
  design: cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "A few personal words from the test sender."),
  gift: null,
  privacyConsent: true,
  personalDelivery: true,
  ...extra,
});
async function create(agent, input = payload()) {
  const r = await agent.call("/api/direct/cards", "POST", input);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data.card;
}
function payments() {
  const stripe = stripeFixture();
  const customerRequests = [];
  const fetcher = async (url, init = {}) => {
    const p = new URL(url).pathname;
    if (p === "/v1/customers") {
      customerRequests.push(new URLSearchParams(init.body));
      return Response.json({ id: "cus_direct_fixture", livemode: false });
    }
    if (p === "/v1/refunds" && init.method === "POST") {
      const v = new URLSearchParams(init.body);
      const result = {
        id: "re_operator_direct",
        object: "refund",
        payment_intent: v.get("payment_intent"),
        amount: Number(v.get("amount")),
        currency: "usd",
        status: "succeeded",
      };
      stripe.refunds.set(result.id, result);
      return Response.json(result);
    }
    const r = await stripe.fetcher(url, init);
    if (p === "/v1/checkout/sessions" && init.method === "POST" && r.ok) {
      const v = await r.json(),
        row = stripe.sessions.get(v.id);
      row.customer = "cus_direct_fixture";
      return Response.json(row);
    }
    return r;
  };
  return { ...stripe, customerRequests, fetcher };
}
async function purchase(f, stripe, c) {
  const q = await f.host.call(`/api/direct/cards/${c.id}/quote`, "POST", {});
  assert.equal(q.status, 200, JSON.stringify(q.data));
  const path = "/api/direct/orders/" + q.data.order.id;
  const checkout = await f.host.call(path + "/checkout", "POST", {});
  assert.equal(checkout.status, 200, JSON.stringify(checkout.data));
  return { path, order: q.data.order };
}

test("standalone free cards send without an account/event; recipient DTO hides contact data; retries and receipt recovery are scoped", async (t) => {
  const f = await setup(t),
    before = {
      events: f.repo.one("SELECT count(*) AS n FROM events").n,
      hosts: f.repo.one("SELECT count(*) AS n FROM hosts").n,
    };
  await verified(f.host);
  const input = payload(),
    c = await create(f.host, input);
  assert.equal((await create(f.host, input)).id, c.id);
  assert.equal(
    (
      await f.host.call("/api/direct/cards", "POST", {
        ...input,
        recipient: { name: "Other", phone: "+12025550125" },
      })
    ).status,
    409,
  );
  assert.equal((await f.other.call("/api/direct/cards/" + c.id)).status, 401);
  await f.other.call("/api/direct/session");
  assert.equal((await f.other.call("/api/direct/cards/" + c.id)).status, 404);
  const row = f.repo.one("SELECT * FROM direct_cards WHERE id=?", c.id);
  assert.equal(
    (
      await f.guest.call(
        "/api/direct/received/" +
          f.repo.decrypt(row.recipient_token_ciphertext),
      )
    ).status,
    404,
  );
  let sent = await f.host.call("/api/direct/cards/" + c.id + "/send", "POST", {
    confirmed: true,
  });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(
    (
      await f.host.call("/api/direct/cards/" + c.id + "/send", "POST", {
        confirmed: true,
      })
    ).status,
    200,
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) AS n FROM direct_sms_outbox WHERE card_id=? AND kind='recipient'",
      c.id,
    ).n,
    1,
  );
  const token = f.repo.decrypt(row.recipient_token_ciphertext),
    r = await f.guest.call("/api/direct/received/" + token);
  assert.equal(r.status, 200);
  assert.equal(r.data.senderName, input.sender.name);
  assert.ok(r.data.design.blocks.find((b) => b.id === "message").text);
  assert.ok(!JSON.stringify(r.data).includes(input.sender.email));
  assert.ok(!JSON.stringify(r.data).includes(input.recipient.phone));
  assert.deepEqual(
    {
      events: f.repo.one("SELECT count(*) AS n FROM events").n,
      hosts: f.repo.one("SELECT count(*) AS n FROM hosts").n,
    },
    before,
  );
  const second = await create(f.host);
  const receipt = c.receiptPath.split("/").pop();
  const restored = await f.other.call(
    "/api/direct/receipt/" + receipt + "/session",
    "POST",
    {},
  );
  assert.equal(restored.status, 200);
  assert.equal(restored.data.cards.length, 1);
  assert.equal(
    (await f.other.call("/api/direct/cards/" + second.id)).status,
    404,
  );
  assert.equal(
    (await f.other.call("/api/direct/cards", "POST", payload())).status,
    403,
  );
  const stopped = await f.guest.call(
    "/api/direct/received/" + token + "/opt-out",
    "POST",
    { actionToken: r.data.actionToken },
  );
  assert.equal(stopped.status, 200);
  assert.equal(
    (
      await f.host.call("/api/direct/cards/" + second.id + "/send", "POST", {
        confirmed: true,
      })
    ).status,
    409,
  );
  assert.equal(
    (await f.host.call("/api/direct/cards/" + c.id + "/revoke", "POST", {}))
      .status,
    200,
  );
  assert.equal(
    (await f.guest.call("/api/direct/received/" + token)).status,
    404,
  );
  const reopened = new SqliteReviewRepository(f.path, { seed: false });
  assert.deepEqual(reopened.key, f.repo.key);
  assert.equal(
    reopened.one("SELECT status FROM direct_cards WHERE id=?", c.id).status,
    "revoked",
  );
  assert.ok(
    !reopened
      .one("SELECT sender_ciphertext FROM direct_cards WHERE id=?", c.id)
      .sender_ciphertext.includes(input.sender.email),
  );
  reopened.close();
});

test("verification enforces CSRF, consent, bounded guesses, expiry and service configuration without creating host accounts", async (t) => {
  const f = await setup(t);
  await f.host.call("/api/direct/session");
  assert.equal(
    (
      await f.host.call("/api/direct/verification", "POST", {
        phone: "+12025550121",
        smsConsent: false,
      })
    ).status,
    422,
  );
  assert.equal(
    (await f.host.call("/api/direct/cards", "POST", payload())).status,
    403,
  );
  const v = await f.host.call(
    "/api/direct/verification",
    "POST",
    { phone: "+12025550121", smsConsent: true },
    { "x-csrf-token": "wrong" },
  );
  assert.equal(v.status, 403);
  const challenge = await f.host.call("/api/direct/verification", "POST", {
    phone: "+12025550121",
    smsConsent: true,
  });
  for (let i = 0; i < 6; i++)
    assert.equal(
      (
        await f.host.call("/api/direct/verification/confirm", "POST", {
          challengeId: challenge.data.challengeId,
          code: "000000",
        })
      ).status,
      422,
    );
  assert.equal(
    f.repo.one(
      "SELECT attempts FROM direct_verifications WHERE id=?",
      challenge.data.challengeId,
    ).attempts,
    5,
  );
  const code = (
    await f.host.call("/api/direct/outbox")
  ).data.messages[0].body.match(/code: (\d{6})/)[1];
  assert.equal(
    (
      await f.host.call("/api/direct/verification/confirm", "POST", {
        challengeId: challenge.data.challengeId,
        code,
      })
    ).status,
    422,
  );
  assert.equal(
    (
      await f.host.call("/api/direct/verification", "POST", {
        phone: "+12025550121",
        smsConsent: true,
      })
    ).status,
    429,
  );
  const other = await setup(t, { smsOptions: { mode: "off" } });
  await other.host.call("/api/direct/session");
  assert.equal(
    (
      await other.host.call("/api/direct/verification", "POST", {
        phone: "+12025550121",
        smsConsent: true,
      })
    ).status,
    503,
  );
  assert.equal(
    other.repo.one("SELECT count(*) AS n FROM direct_sms_outbox").n,
    0,
  );
});

test("phone/handle gifts require an exact review and never create or imply a transfer", async (t) => {
  const f = await setup(t);
  await verified(f.host);
  const g = {
      service: "Cash App",
      kind: "phone",
      identifier: "+12025550122",
      amountMinor: 5000,
    },
    c = await create(f.host, payload({ gift: g }));
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/handoff`, "POST", {
        revision: 1,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/review-gift`, "POST", {
        revision: 2,
        confirmed: true,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/review-gift`, "POST", {
        revision: 1,
        confirmed: true,
      })
    ).status,
    200,
  );
  const hand = await f.host.call(`/api/direct/cards/${c.id}/handoff`, "POST", {
    revision: 1,
  });
  assert.equal(hand.data.status, "unconfirmed");
  assert.equal(hand.data.fictional, true);
  assert.equal(hand.data.url, null);
  assert.equal(
    (
      await f.host.call(
        "/api/direct/cards",
        "POST",
        payload({ gift: { ...g, identifier: "+12025550128" } }),
      )
    ).status,
    422,
  );
  assert.equal(
    (
      await f.host.call(
        "/api/direct/cards",
        "POST",
        payload({
          gift: {
            ...g,
            service: "Zelle",
            kind: "handle",
            identifier: "not-a-zelle-handle",
          },
        }),
      )
    ).status,
    422,
  );
  const real = await create(
    f.host,
    payload({
      recipient: { name: "Reviewed recipient", phone: "+12025551234" },
      gift: {
        service: "Venmo",
        kind: "handle",
        identifier: "Known-Recipient",
        amountMinor: 1234,
      },
    }),
  );
  await f.host.call(`/api/direct/cards/${real.id}/review-gift`, "POST", {
    revision: 1,
    confirmed: true,
  });
  const url = await f.host.call(
    `/api/direct/cards/${real.id}/handoff`,
    "POST",
    { revision: 1 },
  );
  assert.equal(url.data.url, null, "All outbox handoffs are previews");
  const liveService = new DirectService(f.repo, { sms: { mode: "twilio" } });
  const session = f.repo.one(
    "SELECT * FROM direct_sessions WHERE id=(SELECT session_id FROM direct_cards WHERE id=?)",
    real.id,
  );
  assert.equal(
    liveService.handoff(session, real.id, { revision: 1 }).url,
    "https://venmo.com/u/Known-Recipient",
  );
  for (const [kind, identifier, expectedUrl] of [
    ["handle", "$OwnerCashApp", "https://cash.app/$OwnerCashApp"],
    ["phone", "+12025551234", "https://cash.app/send"],
  ]) {
    const card = await create(
      f.host,
      payload({
        recipient: { name: "Reviewed recipient", phone: "+12025551234" },
        gift: { ...g, kind, identifier },
      }),
    );
    await f.host.call(`/api/direct/cards/${card.id}/review-gift`, "POST", {
      revision: 1,
      confirmed: true,
    });
    assert.deepEqual(liveService.handoff(session, card.id, { revision: 1 }), {
      service: "Cash App",
      identifier,
      amountMinor: 5000,
      fictional: false,
      url: expectedUrl,
      requiresRecipientSearch: kind === "phone",
      status: "unconfirmed",
    });
  }
  const fakeHandle = await create(
    f.host,
    payload({
      gift: {
        service: "Venmo",
        kind: "handle",
        identifier: "Known-Recipient",
        amountMinor: 1234,
      },
    }),
  );
  await f.host.call(`/api/direct/cards/${fakeHandle.id}/review-gift`, "POST", {
    revision: 1,
    confirmed: true,
  });
  assert.equal(
    liveService.handoff(session, fakeHandle.id, { revision: 1 }).url,
    null,
    "A fictional SMS recipient stays a preview even with a real handle",
  );
  assert.equal(url.data.status, "unconfirmed");
  assert.equal(f.repo.one("SELECT count(*) AS n FROM gift_intents").n, 0);
});

test("premium direct checkout verifies $4.99, captures a guest customer, waits for explicit send and revokes only the finish on refund", async (t) => {
  const stripe = payments(),
    f = await setup(t, {
      billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
    });
  await verified(f.host);
  const d = {
      ...cardDesignWithNote(createDesign("card", "Wedding", "studio-rosewater-v1"), "A few personal words from the test sender."),
      premiumEdition: "gilded",
    },
    c = await create(f.host, payload({ design: d }));
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", {
        confirmed: true,
      })
    ).status,
    402,
  );
  const { path, order } = await purchase(f, stripe, c);
  assert.equal(order.amountMinor, 499);
  assert.equal(stripe.customerRequests[0].get("email"), "alex@example.test");
  assert.equal(stripe.customerRequests[0].get("phone"), "+12025550121");
  assert.equal((await f.host.call(path)).data.card.order.entitled, false);
  const paid = stripe.pay();
  const hook = await stripe.webhook(
    f.base,
    "checkout.session.completed",
    paid,
    { id: "evt_direct_paid" },
  );
  assert.equal(hook.status, 200, JSON.stringify(hook));
  assert.equal(
    (
      await stripe.webhook(f.base, "checkout.session.completed", paid, {
        id: "evt_direct_paid",
      })
    ).data.repeated,
    true,
  );
  assert.equal(
    f.repo.one("SELECT status FROM direct_cards WHERE id=?", c.id).status,
    "draft",
  );
  assert.equal(
    f.repo.one(
      "SELECT count(*) AS n FROM direct_sms_outbox WHERE card_id=? AND kind='purchase'",
      c.id,
    ).n,
    1,
  );
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", {
        confirmed: true,
      })
    ).status,
    200,
  );
  const row = f.repo.one("SELECT * FROM direct_cards WHERE id=?", c.id),
    token = f.repo.decrypt(row.recipient_token_ciphertext);
  assert.equal(
    (await f.guest.call("/api/direct/received/" + token)).data.design
      .premiumEdition,
    "gilded",
  );
  const refund = {
    id: "re_direct_full",
    object: "refund",
    payment_intent: paid.payment_intent,
    amount: 499,
    currency: "usd",
    status: "succeeded",
  };
  stripe.refunds.set(refund.id, refund);
  assert.equal(
    (await stripe.webhook(f.base, "refund.updated", refund)).status,
    200,
  );
  const received = await f.guest.call("/api/direct/received/" + token);
  assert.equal(received.status, 200);
  assert.equal(received.data.design.premiumEdition, undefined);
  assert.equal(
    received.data.design.blocks.find((b) => b.id === "message").text,
    d.blocks.find((b) => b.id === "message").text,
  );
  assert.equal((await f.host.call(path)).data.card.order.status, "refunded");
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_orders").n, 0);
});

test("signed SMS callbacks bind to the exact outbox row, handle callbacks before create returns, and reject forged status and opt-out", async (t) => {
  const sid = "AC" + "a".repeat(32),
    mg = "MG" + "b".repeat(32),
    token = "sms-fixture-token-not-real",
    origin = "http://localhost:4175";
  const f = await setup(t, {
    smsOptions: {
      mode: "twilio",
      accountSid: sid,
      authToken: token,
      messagingServiceSid: mg,
      publicOrigin: origin,
      viralApproved: true,
      fetcher: async () => Response.json({ sid: "SM" + "c".repeat(32) }),
    },
  });
  await f.host.call("/api/direct/session");
  assert.equal((await f.host.call("/api/direct/outbox")).status, 404);
  const session = f.repo.one("SELECT id FROM direct_sessions");
  f.repo.run(
    "INSERT INTO direct_verifications(id,session_id,phone_hash,phone_ciphertext,code_hash,code_ciphertext,expires_at,attempts,consent_at,used_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    "verify_callback",
    session.id,
    "hashed-phone",
    f.repo.encrypt("+12025550121"),
    "hash",
    f.repo.encrypt("123456"),
    "2099-01-01T00:00:00Z",
    0,
    "2026-12-03T00:00:00Z",
    null,
    "2026-12-03T00:00:00Z",
  );
  const id = crypto.randomUUID();
  f.repo.run(
    "INSERT INTO direct_sms_outbox(id,session_id,verification_id,kind,state,created_at,updated_at) VALUES(?,?,?,'verification','sending',?,?)",
    id,
    session.id,
    "verify_callback",
    f.repo.now(),
    f.repo.now(),
  );
  const path = "/api/direct/sms/status/" + id,
    params = {
      AccountSid: sid,
      MessagingServiceSid: mg,
      MessageSid: "SM" + "d".repeat(32),
      MessageStatus: "delivered",
    };
  async function callback(p, fields, valid = true) {
    const signature = createHmac("sha1", token)
      .update(
        origin +
          p +
          Object.keys(fields)
            .sort()
            .map((k) => k + fields[k])
            .join(""),
      )
      .digest("base64");
    return fetch(f.base + p, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-twilio-signature": valid ? signature : "forged",
      },
      body: new URLSearchParams(fields),
    });
  }
  assert.equal((await callback(path, params, false)).status, 403);
  assert.equal((await callback(path, params)).status, 200);
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE id=?", id).state,
    "delivered",
  );
  assert.equal(
    (await callback(path, { ...params, MessageStatus: "queued" })).status,
    200,
  );
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE id=?", id).state,
    "delivered",
  );
  assert.equal(
    (await callback(path, { ...params, MessageSid: "SM" + "e".repeat(32) }))
      .status,
    409,
  );
  const stop = {
    AccountSid: sid,
    MessagingServiceSid: mg,
    From: "+12025550121",
    Body: "STOP",
  };
  assert.equal(
    (await callback("/api/direct/sms/inbound", stop, false)).status,
    403,
  );
  assert.equal((await callback("/api/direct/sms/inbound", stop)).status, 200);
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM direct_sms_suppressions").n,
    1,
  );
});

export { verified, payload, payments, create, purchase };

test("operator lookup/refunds require role, CSRF and fresh authentication and return the original guest contact snapshot", async (t) => {
  const stripe = payments(),
    f = await setup(t, {
      billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
    });
  await verified(f.host);
  const c = await create(
    f.host,
    payload({
      design: {
        ...cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "A few personal words from the test sender."),
        premiumEdition: "celebration",
      },
    }),
  );
  const { order } = await purchase(f, stripe, c);
  await stripe.webhook(f.base, "checkout.session.completed", stripe.pay());
  assert.equal(
    (await f.host.call("/api/admin/direct-cards/" + order.id)).status,
    401,
  );
  await f.other.login();
  assert.equal(
    (await f.other.call("/api/admin/direct-cards/" + order.id)).status,
    403,
  );
  await f.operator.login("operator@digitalcardbox.test");
  const found = await f.operator.call(
    "/api/admin/direct-cards/search",
    "POST",
    { contact: "alex@example.test" },
  );
  assert.equal(found.status, 200);
  assert.equal(found.data.orders[0].id, order.id);
  const details = await f.operator.call("/api/admin/direct-cards/" + order.id);
  assert.equal(details.status, 200);
  assert.equal(details.data.sender.phone, "+12025550121");
  assert.equal(details.data.customerId, "cus_direct_fixture");
  assert.equal(
    (
      await f.host.call(
        "/api/direct/cards/" + c.id + "/refund-request",
        "POST",
        { reason: "Duplicate greeting purchase" },
      )
    ).status,
    200,
  );
  f.repo.run(
    "UPDATE host_sessions SET authenticated_at='2026-01-01T00:00:00Z' WHERE host_id=?",
    f.repo.one(
      "SELECT id FROM hosts WHERE email='operator@digitalcardbox.test'",
    ).id,
  );
  assert.equal(
    (
      await f.operator.call(
        "/api/admin/direct-cards/" + order.id + "/refund",
        "POST",
        {},
      )
    ).status,
    401,
  );
  await f.operator.login("operator@digitalcardbox.test");
  assert.equal(
    (
      await f.operator.call(
        "/api/admin/direct-cards/" + order.id + "/refund",
        "POST",
        {},
        { "x-csrf-token": "wrong" },
      )
    ).status,
    403,
  );
  const refund = await f.operator.call(
    "/api/admin/direct-cards/" + order.id + "/refund",
    "POST",
    {},
  );
  assert.equal(refund.status, 200, JSON.stringify(refund.data));
  assert.equal(refund.data.order.status, "refunded");
  assert.equal(
    (
      await f.operator.call(
        "/api/admin/direct-cards/" + order.id + "/refund",
        "POST",
        {},
      )
    ).status,
    200,
  );
  assert.equal(stripe.refunds.size, 1);
});

test("mismatched provider amounts fail closed and refund-before-paid or dispute events cannot re-grant a revoked premium card", async (t) => {
  const stripe = payments(),
    f = await setup(t, {
      billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
    });
  await verified(f.host);
  const c = await create(
    f.host,
    payload({
      design: {
        ...cardDesignWithNote(createDesign("card", "Wedding", "studio-rosewater-v1"), "A few personal words from the test sender."),
        premiumEdition: "gilded",
      },
    }),
  );
  const { path } = await purchase(f, stripe, c),
    paid = stripe.pay();
  paid.amount_total = 500;
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", paid)).status,
    409,
  );
  assert.equal(
    f.repo.one(
      "SELECT entitled FROM billing_direct_orders WHERE card_id=?",
      c.id,
    ).entitled,
    0,
  );
  paid.amount_total = 499;
  const ref = {
    id: "re_before_paid_direct",
    payment_intent: paid.payment_intent,
    amount: 499,
    currency: "usd",
    status: "succeeded",
    livemode: false,
  };
  stripe.refunds.set(ref.id, ref);
  assert.equal(
    (await stripe.webhook(f.base, "refund.created", ref)).status,
    200,
  );
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", paid)).status,
    200,
  );
  const result = await f.host.call(path);
  assert.equal(result.data.card.order.status, "refunded");
  assert.equal(result.data.card.order.entitled, false);
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", {
        confirmed: true,
      })
    ).status,
    402,
  );
});

test("creator-owned AI art is claimed to one direct card and survives studio session expiry without leaking to another sender", async (t) => {
  const f = await setup(t);
  await verified(f.host);
  const csrf = f.host.csrf;
  await f.host.call("/api/studio/session");
  f.host.csrf = csrf;
  const studio = f.repo.one(
      "SELECT token_hash FROM studio_sessions ORDER BY rowid DESC LIMIT 1",
    ),
    artId = crypto.randomUUID();
  const bytes = Buffer.from("RIFF0000WEBP-original-owned-art");
  f.repo.run(
    "INSERT INTO studio_jobs(id,session_hash,request_key,kind,choices,state,image,mime,created_at) VALUES(?,?,?,'card','{}','approved',?,'image/webp',?)",
    artId,
    studio.token_hash,
    "approved-direct-fixture",
    bytes,
    f.repo.now(),
  );
  const d = { ...cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "A few personal words from the test sender."), artId };
  const c = await create(f.host, payload({ design: d }));
  await verified(f.other, "+12025550131");
  const otherCsrf = f.other.csrf;
  await f.other.call("/api/studio/session");
  f.other.csrf = otherCsrf;
  assert.equal(
    (await f.other.call("/api/direct/cards", "POST", payload({ design: d })))
      .status,
    404,
  );
  assert.equal(
    (await f.other.call(`/api/direct/cards/${c.id}/art`)).status,
    404,
  );
  assert.equal(
    (
      await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", {
        confirmed: true,
      })
    ).status,
    200,
  );
  f.repo.run("UPDATE studio_sessions SET expires_at='2020-01-01T00:00:00Z'");
  const row = f.repo.one(
    "SELECT recipient_token_ciphertext FROM direct_cards WHERE id=?",
    c.id,
  );
  const image = await fetch(
    f.base +
      "/api/direct/received/" +
      f.repo.decrypt(row.recipient_token_ciphertext) +
      "/art",
  );
  assert.equal(image.status, 200);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
});

test("an unknown text-send outcome is never retried, early delivery wins and the segment budget pauses durable work", async (t) => {
  const f = await setup(t);
  await verified(f.host);
  const c = await create(f.host);
  f.repo.run(
    "UPDATE direct_cards SET status='sent',sent_at=? WHERE id=?",
    f.repo.now(),
    c.id,
  );
  const row = f.repo.one("SELECT * FROM direct_cards WHERE id=?", c.id),
    s = f.repo.one("SELECT * FROM direct_sessions WHERE id=?", row.session_id);
  const direct = new DirectService(f.repo, {
    sms: { mode: "outbox", publicOrigin: "https://example.com" },
  });
  direct.queue(row.session_id, row.id, null, "recipient");
  let calls = 0;
  direct.sms.send = async () => {
    calls++;
    return { state: "uncertain", errorCode: "network_outcome_unknown" };
  };
  await direct.flushSms();
  await direct.flushSms();
  assert.equal(calls, 1);
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE kind='recipient'")
      .state,
    "uncertain",
  );
  direct.queue(row.session_id, row.id, null, "receipt");
  direct.sms.send = async (_to, _body, id) => {
    calls++;
    f.repo.run(
      "UPDATE direct_sms_outbox SET state='delivered',provider_sid=?,error_code=NULL WHERE id=?",
      "SM" + "c".repeat(32),
      id,
    );
    return { sid: "SM" + "c".repeat(32), state: "accepted" };
  };
  await direct.flushSms();
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE kind='receipt'")
      .state,
    "delivered",
  );
  direct.sms.dailySegments=200;
  direct.queue(row.session_id, row.id, null, "purchase");
  for (let n = 0; n < 200; n++) {
    try {
      direct.quota("sms:segments:global", 200);
    } catch (e) {
      assert.equal(e.status, 429);
      break;
    }
  }
  await direct.flushSms();
  assert.equal(direct.quotaPaused, true);
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE kind='purchase'")
      .state,
    "pending",
  );
  assert.equal(calls, 2);
});

const twilioOptions = {
  mode: "twilio",
  accountSid: "AC" + "a".repeat(32),
  authToken: "private-fixture-token-not-real",
  messagingServiceSid: "MG" + "b".repeat(32),
  publicOrigin: "https://example.com",
  viralApproved: true,
};

test("live SMS rejects shared-country-code destinations before storing a verification or card", async (t) => {
  const requests = [];
  const f = await setup(t, {
    allowedOrigins: [twilioOptions.publicOrigin],
    smsOptions: {
      ...twilioOptions,
      fetcher: async (_url, init) => {
        requests.push(new URLSearchParams(init.body));
        return Response.json({ sid: "SM" + "c".repeat(32) });
      },
    },
  });
  const origin = { origin: twilioOptions.publicOrigin };
  await f.host.call("/api/direct/session");
  for (const phone of ["+14165550122", "+12425550122", "+18005550122"]) {
    const verification = await f.host.call(
      "/api/direct/verification", "POST", { phone, smsConsent: true }, origin,
    );
    assert.equal(verification.status, 422);
    assert.equal(verification.data.error.code, "sms_destination_unsupported");
  }
  assert.equal(requests.length, 0);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM direct_verifications").n, 0);

  const verification = await f.host.call(
    "/api/direct/verification", "POST", { phone: "(202) 555-0121", smsConsent: true }, origin,
  );
  assert.equal(verification.status, 200, JSON.stringify(verification.data));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].get("To"), "+12025550121");
  const code = requests[0].get("Body").match(/code: (\d{6})/)[1];
  const confirm = await f.host.call(
    "/api/direct/verification/confirm", "POST",
    { challengeId: verification.data.challengeId, code }, origin,
  );
  assert.equal(confirm.status, 200);

  const foreignDraft = await f.host.call("/api/direct/cards", "POST", payload({
    recipient: { name: "Sam Recipient", phone: "+14165550122" },
  }));
  assert.equal(foreignDraft.status, 422);
  assert.equal(foreignDraft.data.error.code, "sms_destination_unsupported");
  assert.equal(f.repo.one("SELECT count(*) AS n FROM direct_cards").n, 0);
  await create(f.host);
  assert.equal(requests.length, 1);
});

test("previously saved non-US SMS drafts and outbox entries cannot send through Twilio", async (t) => {
  const f = await setup(t);
  await verified(f.host, "+12025550121");
  const card = await create(f.host);
  const row = f.repo.one("SELECT * FROM direct_cards WHERE id=?", card.id);
  const session = f.repo.one("SELECT * FROM direct_sessions WHERE id=?", row.session_id);
  const phone = "+14165550121";
  const legacy = new DirectService(f.repo);
  f.repo.run("UPDATE direct_sessions SET phone_hash=?,phone_ciphertext=? WHERE id=?",legacy.digest("phone",phone), f.repo.encrypt(phone),session.id);
  session.phone_hash=legacy.digest("phone",phone);
  f.repo.run("UPDATE direct_cards SET sender_ciphertext=? WHERE id=?",f.repo.encrypt(JSON.stringify({...JSON.parse(f.repo.decrypt(row.sender_ciphertext)),phone})),row.id);
  let requests = 0;
  const direct = new DirectService(f.repo, {
    billing: f.billing,
    sms: { ...twilioOptions, fetcher: () => { requests++; } },
  });
  await assert.rejects(
    direct.send(session, row.id, { confirmed: true }),
    (error) => error.code === "sms_destination_unsupported",
  );
  assert.equal(f.repo.one("SELECT status FROM direct_cards WHERE id=?", card.id).status, "draft");

  direct.queue(row.session_id, row.id, null, "purchase");
  await direct.flushSms();
  const message = f.repo.one("SELECT state, error_code FROM direct_sms_outbox WHERE kind='purchase'");
  assert.equal(message.state, "failed");
  assert.equal(message.error_code, "sms_destination_unsupported");
  assert.equal(requests, 0);
});

test("Twilio keeps credentials on its fixed HTTPS endpoint and accepts signed callbacks while new sends are paused", async () => {
  const options = twilioOptions;
  let requests = 0;
  const sms = new SmsProvider({
    ...options,
    fetcher: async (url, init) => {
      requests++;
      assert.equal(
        url,
        "https://api.twilio.com/2010-04-01/Accounts/" +
          options.accountSid +
          "/Messages.json",
      );
      assert.equal(init.redirect, "manual");
      const form = new URLSearchParams(init.body);
      assert.equal(
        form.get("StatusCallback"),
        "https://example.com/api/direct/sms/status/opaque-id",
      );
      assert.equal(form.get("To"), "+12025550122");
      return new Response(null, {
        status: 302,
        headers: { location: "https://untrusted.invalid" },
      });
    },
  });
  assert.equal(
    (await sms.send("+12025550122", "A private card.", "opaque-id")).state,
    "uncertain",
  );
  assert.equal(requests, 1);
  sms.mode = "off";
  sms.viralApproved = false;
  const path = "/api/direct/sms/inbound",
    params = {
      AccountSid: options.accountSid,
      From: "+12025550122",
      Body: "STOP",
    };
  const signature = createHmac("sha1", options.authToken)
    .update(
      options.publicOrigin +
        path +
        Object.keys(params)
          .sort()
          .map((k) => k + params[k])
          .join(""),
    )
    .digest("base64");
  assert.doesNotThrow(() => sms.verify(path, params, signature));
  assert.equal(sms.configured, false);
  assert.throws(
    () => sms.verify(path, params, "forged"),
    (e) => e.status === 403,
  );
});

test("a reserved earlier migration applies once after 010 without rerunning it or replacing encrypted cards", async (t) => {
  const f = await setup(t);
  await verified(f.host);
  const c = await create(f.host),
    before = f.repo.one("SELECT * FROM direct_cards WHERE id=?", c.id);
  const { ReviewRepository } = await import("../adapters/repository.mjs");
  f.repo.run("DELETE FROM review_schema_versions WHERE version=9");
  const migrations = [
    {
      version: 9,
      sql: "CREATE TABLE reserved_wallet_fixture(id INTEGER PRIMARY KEY);INSERT INTO reserved_wallet_fixture VALUES(1);INSERT INTO review_schema_versions VALUES(9,'test');",
    },
    { version: 10, sql: "THIS MUST NEVER RUN" },
  ];
  for (let n = 0; n < 2; n++)
    new ReviewRepository(f.repo.db, {
      key: f.repo.key,
      seed: false,
      migrations,
    });
  assert.equal(
    f.repo.one("SELECT count(*) AS n FROM reserved_wallet_fixture").n,
    1,
  );
  assert.deepEqual(
    f.repo.one("SELECT * FROM direct_cards WHERE id=?", c.id),
    before,
  );
});

test("a paid card remains recorded while SMS is paused and an authorized resume dispatches its durable purchase notice", async (t) => {
  const stripe = payments(),
    f = await setup(t, {
      billingOptions: { ...stripe.options, fetcher: stripe.fetcher },
    });
  await verified(f.host);
  const d = {
    ...cardDesignWithNote(createDesign("card", "Birthday", "studio-cherry-v1"), "A few personal words from the test sender."),
    premiumEdition: "gilded",
  };
  const c = await create(f.host, payload({ design: d }));
  await purchase(f, stripe, c);
  f.repo.run(
    "UPDATE runtime_settings SET value='0' WHERE key='direct_sms_enabled'",
  );
  assert.equal(
    (await stripe.webhook(f.base, "checkout.session.completed", stripe.pay()))
      .status,
    200,
  );
  assert.equal(
    f.repo.one(
      "SELECT entitled FROM billing_direct_orders WHERE card_id=?",
      c.id,
    ).entitled,
    1,
  );
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE kind='purchase'")
      .state,
    "pending",
  );
  await f.operator.login("operator@digitalcardbox.test");
  assert.equal(
    (
      await f.operator.call("/api/admin/direct-cards/settings", "PATCH", {
        cardsEnabled: true,
        smsEnabled: true,
      })
    ).status,
    200,
  );
  assert.equal(
    f.repo.one("SELECT state FROM direct_sms_outbox WHERE kind='purchase'")
      .state,
    "accepted",
  );
});

test("hosted DEV defaults to a reserved-number outbox while other hosted environments require explicit SMS configuration", () => {
  assert.equal(smsOptions({ DCB_ENV: "dev" }, true).mode, "outbox");
  assert.equal(
    smsOptions(
      { DCB_ENV: "dev", DCB_AUTH_ORIGIN: "https://dev.example.com" },
      true,
    ).publicOrigin,
    "https://dev.example.com",
  );
  assert.equal(
    smsOptions(
      {
        DCB_ENV: "dev",
        DCB_SMS_MODE: "twilio",
        DCB_AUTH_ORIGIN: "https://dev.example.com",
      },
      true,
    ).publicOrigin,
    "",
  );
  assert.equal(smsOptions({ DCB_ENV: "dev" }, true).testRecipientsOnly, true);
  assert.equal(smsOptions({ DCB_ENV: "prod" }, true).mode, "off");
  assert.equal(smsOptions({}, true).mode, "off");
  assert.equal(
    smsOptions({ DCB_ENV: "dev", DCB_SMS_MODE: "twilio" }, true).mode,
    "twilio",
  );
});

test("DEV sent history needs a registered owner plus sender proof and keeps receipt capabilities separate", async t => {
  const auth = authFixture();
  const f = await setup(t, { environment: "dev", authOptions: auth.options });
  const path = "/api/direct/history";
  const guest = new Agent(f.base);
  const signIn = async (agent, user = auth.initial) => {
    const result = await agent.call("/api/auth/login", "POST", { email: user.email, password: user.password });
    assert.equal(result.status, 200);
    return result.data.csrfToken;
  };
  const make = (agent, email = auth.initial.email) => create(agent, payload({ sender: { name: "A", email } }));
  const send = (agent, card, headers = {}) => agent.call("/api/direct/cards/" + card.id + "/send", "POST", { confirmed: true }, headers);
  await verified(guest);
  const card = await make(guest);
  const sent = await send(guest, card);
  assert.equal(sent.status, 200);
  const other = await make(guest, "another@example.invalid");
  assert.equal((await send(guest, other)).status, 200);
  await make(guest); // An unsent draft must not appear.
  assert.equal((await guest.call(path)).status, 401);
  const separate = new Agent(f.base);
  await signIn(separate);
  await separate.call(path, "POST", {});
  assert.deepEqual((await separate.call(path)).data.cards, []);
  const directCsrf = guest.csrf;
  const csrf = await signIn(guest);
  assert.equal((await guest.call(path, "POST", {}, { "x-csrf-token": directCsrf })).status, 403);
  assert.equal((await guest.call(path, "POST", {})).status, 200);
  const list = await separate.call(path);
  assert.deepEqual(list.data.cards, [{ id: card.id, recipientName: "Sam Recipient", sentAt: sent.data.card.sentAt }]);
  const detail = await separate.call(path + "/" + card.id);
  assert.equal(detail.status, 200);
  assert.deepEqual(Object.keys(detail.data).sort(), ["design", "senderName"]);
  const stranger = new Agent(f.base);
  await signIn(stranger, auth.add("stranger@example.invalid"));
  assert.equal((await stranger.call(path + "/" + card.id)).status, 404);
  assert.equal((await stranger.call(path + "/" + card.id + "/art")).status, 404);
  assert.equal((await stranger.call(path + "?before=" + card.id)).status, 422);
  const claim = (agent, url) => agent.call(path, "POST", { receipt: url.split("/").pop() });
  assert.equal((await claim(stranger, card.receiptPath)).status, 404);
  const prior = new Agent(f.base);
  await verified(prior, "+12025550129");
  const older = await make(prior);
  const delivered = await send(prior, older);
  assert.equal((await claim(separate, delivered.data.card.cardPath)).status, 404);
  const recovered = new Agent(f.base);
  const receipt = older.receiptPath.split("/").pop();
  assert.equal((await recovered.call("/api/direct/receipt/" + receipt + "/session", "POST", {})).data.restricted, true);
  await signIn(recovered);
  await recovered.call(path, "POST", {});
  assert.equal((await recovered.call(path)).data.cards.length, 1);
  assert.equal((await claim(separate, older.receiptPath)).status, 200);
  assert.equal((await claim(separate, older.receiptPath)).status, 200);
  assert.equal((await guest.call(path)).data.cards.length, 2);
  guest.csrf = directCsrf;
  const newCard = await create(guest, payload({ recipient: { name: "Jo", phone: "+12025550133" } }));
  assert.equal((await send(guest, newCard, { "x-dcb-account-csrf": "bad" })).status, 403);
  assert.equal((await send(guest, newCard, { "x-dcb-account-csrf": csrf })).status, 200);
  assert.equal((await separate.call(path)).data.cards.length, 3);
  await guest.call("/api/direct/cards/" + card.id + "/revoke", "POST", {});
  assert.equal((await separate.call(path)).data.cards.length, 2);
  assert.equal((await separate.call(path + "/" + card.id)).status, 404);
  assert.equal((await claim(separate, card.receiptPath)).status, 404);
});

test("DEV history paginates tied send times without duplicates or omissions", async t => {
  const auth = authFixture();
  const f = await setup(t, { environment: "dev", authOptions: auth.options });
  const agent = new Agent(f.base);
  const login = await agent.call("/api/auth/login", "POST", {
    email: auth.initial.email, password: auth.initial.password,
  });
  const host = login.data.account.id;
  const ids = [];
  // Seed the history projection without queuing texts or bypassing send quotas.
  for (const phone of ["+12025550141", "+12025550142"]) {
    const sender = new Agent(f.base);
    await verified(sender, phone);
    for (let i = 0; i < 11; i++) {
      const card = await create(sender);
      f.repo.run("UPDATE direct_cards SET status='sent',sent_at=?,sender_account_id=? WHERE id=?", f.repo.now(), host, card.id);
      ids.push(card.id);
    }
  }
  const page = (await agent.call("/api/direct/history")).data;
  assert.equal(page.cards.length, 20);
  const last = (await agent.call("/api/direct/history?before=" + page.next)).data;
  assert.equal(last.next, null);
  assert.deepEqual([...page.cards, ...last.cards].map(c => c.id), ids.sort().reverse());
});

test("email cards verify their sender and deliver privately while SMS is off", async (t) => {
  const stripe = payments();
  const f = await setup(t, { smsOptions: { mode: "off" }, billingOptions: { ...stripe.options, fetcher: stripe.fetcher } });
  await f.host.call("/api/direct/session");
  const form = payload({ deliveryChannel: "email", recipient: { name: "Sam Recipient", email: "sam@example.test" } });
  assert.equal((await f.host.call("/api/direct/cards", "POST", form)).status, 403);
  const issued = await f.host.call("/api/direct/email/verification", "POST", { email: form.sender.email, emailConsent: true });
  assert.equal(issued.status, 200, JSON.stringify(issued.data));
  const out = await f.host.call("/api/direct/email/outbox");
  const code = out.data.messages.find(m => m.kind === "verification").body.match(/code: (\d{6})/)[1];
  await f.other.call("/api/direct/session");
  assert.equal((await f.other.call("/api/direct/email/verification/confirm", "POST", { challengeId: issued.data.challengeId, code })).status, 422);
  const checked = await f.host.call("/api/direct/email/verification/confirm", "POST", { challengeId: issued.data.challengeId, code });
  assert.equal(checked.data.verifiedEmail, form.sender.email);
  assert.equal(checked.data.verifiedPhone, null);
  assert.equal((await f.host.call("/api/direct/cards", "POST", { ...form, sender: { ...form.sender, email: "other@example.test" } })).status, 403);
  form.design.premiumEdition = "gilded";
  const c = await create(f.host, form);
  assert.equal(c.deliveryChannel, "email");
  assert.equal((await create(f.host, form)).id, c.id);
  assert.equal((await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", { confirmed: true })).status, 402);
  const order = await purchase(f, stripe, c);
  assert.equal((await stripe.webhook(f.base, "checkout.session.completed", stripe.pay())).status, 200);
  const state = await f.host.call(order.path);
  assert.equal(state.data.card.order.entitled, true);
  const sent = await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", { confirmed: true });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal((await f.host.call(`/api/direct/cards/${c.id}/send`, "POST", { confirmed: true })).status, 200);
  assert.equal(f.repo.one("SELECT count(*) n FROM direct_email_outbox WHERE card_id=? AND kind='recipient'", c.id).n, 1);
  assert.equal(f.repo.one("SELECT count(*) n FROM direct_sms_outbox WHERE card_id=?", c.id).n, 0);
  const token = sent.data.card.cardPath.split("/").pop();
  const received = await f.guest.call("/api/direct/received/" + token);
  assert.equal(received.status, 200);
  assert.equal(received.data.deliveryChannel, "email");
  assert.ok(!JSON.stringify(received.data).includes(form.sender.email));
  assert.ok(!JSON.stringify(received.data).includes(form.recipient.email));
  assert.equal((await f.guest.call("/api/direct/received/" + token + "/opt-out", "POST", { actionToken: received.data.actionToken })).status, 200);
  const next = await create(f.host, { ...form, requestKey: crypto.randomUUID() });
  assert.equal((await f.host.call(`/api/direct/cards/${next.id}/send`, "POST", { confirmed: true })).status, 409);
  await f.host.call(`/api/direct/cards/${c.id}/revoke`, "POST", {});
  assert.equal((await f.guest.call("/api/direct/received/" + token)).status, 404);
});

test("SQLite 017 upgrades a DEV database at 022 without invalidating an existing SMS link", async (t) => {
  const f = await setup(t);
  await verified(f.host);
  const card = await create(f.host);
  const sent = await f.host.call("/api/direct/cards/" + card.id + "/send", "POST", { confirmed: true });
  assert.equal(sent.status, 200);
  const path = "/api/direct/received/" + sent.data.card.cardPath.split("/").pop();
  const before = await f.guest.call(path);
  assert.equal(before.status, 200);

  // Recreate the pre-port schema, keeping the actual encrypted card and queue.
  f.repo.db.exec(`
    DROP TABLE email_dispatches;
    DROP TABLE sending_pauses;
    DROP TABLE email_events;
    DROP TABLE email_send_days;
    DROP INDEX invitation_batch_state;
    DROP INDEX invitation_recipient_state;
    DROP INDEX email_message_provider;
    DROP INDEX direct_sms_outbox_due;
    DROP INDEX invitation_messages_due;
    ALTER TABLE direct_sms_outbox DROP COLUMN not_before;
    ALTER TABLE invitation_messages DROP COLUMN not_before;
    ALTER TABLE invitation_messages DROP COLUMN phone_origin;
    ALTER TABLE invitation_messages DROP COLUMN source;
    ALTER TABLE invitation_batches DROP COLUMN consent_text;
    DELETE FROM review_schema_versions WHERE version=25;
    DROP TABLE direct_email_outbox;
    DROP TABLE direct_email_verifications;
    DROP TABLE direct_email_suppressions;
    DROP INDEX direct_recipient_email;
    ALTER TABLE direct_cards DROP COLUMN recipient_email_hash;
    ALTER TABLE direct_cards DROP COLUMN delivery_channel;
    ALTER TABLE direct_sessions DROP COLUMN email_verified_at;
    ALTER TABLE direct_sessions DROP COLUMN email_ciphertext;
    ALTER TABLE direct_sessions DROP COLUMN email_hash;
    DELETE FROM review_schema_versions WHERE version=17;
  `);
  assert.equal(f.repo.one("SELECT max(version) AS version FROM review_schema_versions").version, 28);
  const upgraded = new SqliteReviewRepository(f.path);
  upgraded.close();

  const after = await f.guest.call(path);
  assert.equal(after.status, 200);
  assert.equal(after.data.deliveryChannel, "sms");
  assert.equal(after.data.senderName, before.data.senderName);
  assert.deepEqual(after.data.design, before.data.design);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM direct_email_outbox").n, 0);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM direct_sms_outbox WHERE card_id=? AND kind='recipient'", card.id).n, 1);
});
