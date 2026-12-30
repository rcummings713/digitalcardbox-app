import assert from "node:assert/strict";
import { makeCart } from "./cart-payment-fixture.mjs";
import { base } from "./cart-fixture.mjs";
import { createDesign } from "../../src/modules/design/contracts.ts";
export async function makeInvitations(host, kind = "save-the-date", n = 40) {
  await host.login();
  const account = host.csrf;
  const event = (await host.call("/api/host/workspace")).data.events[0];
  const path = "/api/host/events/" + event.id + "/stationery";
  const design = {
    ...createDesign("invitation", event.type),
    variant: kind === "save-the-date" ? kind : undefined,
  };
  const created = await host.call(path, "POST", {
    kind,
    design,
    name: "Party",
  });
  assert.equal(created.status, 200, JSON.stringify(created.data).slice(0, 120));
  const revision = { designId: created.data.id, designRevision: 1 };
  assert.equal(
    (
      await host.call(path + "/select", "POST", {
        ...revision,
        eventRevision: event.revision,
      })
    ).status,
    200,
  );
  await host.call("/api/direct/session");
  const headers = { "x-dcb-account-csrf": account };
  const payload = {
    eventId: event.id,
    batch: {
      ...revision,
      requestKey: crypto.randomUUID(),
      terms: true,
      confirmed: true,
      recipients: Array.from({ length: n }, (_, i) => ({
        name: "Guest " + i,
        email: "guest" + i + "@example.test",
        emailSelected: true,
        source: "csv",
      })),
    },
  };
  return { event, payload, headers };
}
export async function mixedChecks(t, setup, mode) {
  const f = mode === "free" ? await setup(t) : await makeCart(t, setup, 5);
  const { host, repo, stripe } = f,
    { headers, payload, event } = await makeInvitations(host);
  const add = () => host.call(base + "/invitations", "POST", payload, headers);
  assert.equal(
    (await host.call(base + "/invitations", "POST", payload)).status,
    403,
  );
  const first = await add();
  assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 160));
  const { revision, quantity, lines } = first.data;
  assert.equal(quantity, mode === "free" ? 0 : 5);
  assert.equal(lines.at(-1).invitationCount, 40);
  assert.equal((await add()).data.revision, revision);
  assert.equal(
    (await repo.one("SELECT count(*) n FROM invitation_messages")).n,
    0,
  );
  const free = () =>
    host.call(
      base + "/send-free",
      "POST",
      { revision, confirmed: true },
      headers,
    );
  if (mode === "free") {
    const r = await free();
    assert.equal(r.data.queued, 40, JSON.stringify(r.data));
    assert.equal((await free()).status, 409);
    assert.equal(
      (await repo.one("SELECT count(*) n FROM billing_cart_orders")).n,
      0,
    );
    assert.equal(
      (await repo.one("SELECT count(*) n FROM invitation_messages")).n,
      40,
    );
    return;
  }
  assert.equal((await free()).status, 409);
  assert.equal(
    (await host.call(base + "/checkout", "POST", { ...f.input, revision }))
      .status,
    403,
  );
  const checkout = () =>
    host.call(base + "/checkout", "POST", { ...f.input, revision }, headers);
  if (mode === "stale") {
    await repo.run(
      "UPDATE invitation_designs SET revision=revision+1 WHERE event_id=?",
      event.id,
    );
    assert.equal((await checkout()).status, 409);
    assert.equal(stripe.sessions.size, 0);
    return;
  }
  const result = await checkout();
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal(result.data.order.amountMinor, 1495);
  assert.equal(
    (await repo.one("SELECT count(*) n FROM invitation_messages")).n,
    0,
  );
  assert.equal(
    (await repo.one("SELECT status FROM cart_invitation_holds")).status,
    "held",
  );
  if (mode === "cancel") {
    const r = await host.call(base + "/checkout/cancel", "POST", {});
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(
      (await repo.one("SELECT count(*) n FROM cart_invitation_holds")).n,
      0,
    );
    return;
  }
  if (mode === "closed")
    await repo.run("UPDATE events SET status='paused' WHERE id=?", event.id);
  const value = stripe.pay();
  assert.equal(value.line_items.data[0].quantity, 5);
  for (let i = 0; i < 10; i++) {
    const paid = await stripe.webhook(
      f.base,
      "checkout.session.completed",
      value,
      { id: "evt_mixed_once" },
    );
    assert.equal(paid.status, 200, JSON.stringify(paid.data));
  }
  assert.equal(
    (
      await repo.one(
        "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'",
      )
    ).n,
    5,
  );
  assert.equal(
    (await repo.one("SELECT count(*) n FROM invitation_messages")).n,
    mode === "closed" ? 0 : 40,
  );
  const record = await repo.one("SELECT * FROM cart_invitation_holds");
  assert.equal(record.snapshot_ciphertext, null);
  assert.equal(record.status, mode === "closed" ? "closed" : "released");
  const response = await host.call(base + "-orders/" + result.data.order.id);
  assert.equal(response.data.order.invitationBatches[0].status, record.status);
}
