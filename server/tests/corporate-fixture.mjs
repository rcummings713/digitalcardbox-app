import assert from "node:assert/strict";
import { base } from "./cart-fixture.mjs";
import { directPayload } from "./direct-payment-fixture.mjs";
import { makeCart } from "./cart-payment-fixture.mjs";
export async function corporateJourney(t, setup) {
  const f = await makeCart(t, setup, 1);
  const { host, repo, stripe } = f;
  await host.call(base + "/lines/" + f.cart.lines[0].id, "DELETE");
  const call = (path, body) => host.call(base + path, "POST", body);
  const design = directPayload().design;
  const campaign = {
    company: "Orchard",
    department: "People team",
    quantity: 2,
    logo: "",
  };
  const create = (n) =>
    call("/campaign", {
      design,
      requestKey: crypto.randomUUID(),
      campaign: { ...campaign, quantity: n },
    });
  assert.equal((await create(101)).status, 409);
  assert.equal((await create(25)).status, 409);
  const created = await create(2);
  assert.equal(created.status, 200, JSON.stringify(created.data).slice(0, 150));
  const line = created.data.id;
  const current = async () => (await host.call(base)).data;
  const c = await current();
  assert.equal(c.campaign.company, campaign.company);
  assert.equal((await call("/quote", { purchaseQuantity: 3 })).status, 409);
  assert.equal(
    (
      await call("/lines/" + line + "/recipients", {
        requestKey: crypto.randomUUID(),
        recipients: [{ name: "Alex", email: "a@example.test" }],
      })
    ).status,
    409,
  );
  const rename = (orderId, senderName, previous = "") =>
    host.call(base + "/campaign-sender", "POST", { orderId, senderName, previous });
  assert.equal((await rename("unpaid", "Andrea")).status, 409);
  const order = await f.checkout({
    purchaseQuantity: 2,
    revision: c.revision,
    expectedTotalMinor: 598,
  });
  const paid = await stripe.webhook(
    f.base,
    "checkout.session.completed",
    stripe.pay(),
  );
  assert.equal(paid.status, 200);
  const receipt = (await host.call("/api/direct/email/outbox")).data.messages.filter(m=>m.kind==="company_purchase");
  assert.equal(receipt.length,1);
  assert.match(receipt[0].body,/5\.98 USD/);
  const original = await current();
  assert.equal((await rename("wrong", "Andrea")).status, 409);
  assert.equal((await rename(order.id, "Bad\nName")).status, 422);
  assert.equal((await rename(order.id, "Andrea")).status, 200);
  assert.equal((await rename(order.id, "Stale")).status, 409);
  const changed = await current();
  assert.ok(changed.revision > original.revision);
  assert.equal(changed.campaign.senderName, "Andrea");
  assert.deepEqual(changed.sender, original.sender);
  const link = await call("/signup-link",{orderId:order.id});
  assert.equal(link.status,200);
  const enrolled=await call("/join",{token:link.data.token,name:"Alex",consent:true});
  assert.equal(enrolled.status,200,JSON.stringify(enrolled.data));
  const signedUp=await current();
  assert.equal(signedUp.quantity,1);
  assert.equal((await call("/signup-link",{orderId:order.id,disable:true})).status,200);
  const cleared=await host.call(base+"/lines/"+line+"/recipients","PATCH",{
    revision:signedUp.lines[0].revision,recipients:[],requestKey:crypto.randomUUID(),
  });
  assert.equal(cleared.status,200);
  const result = await call("/lines/" + line + "/recipients", {
    requestKey: crypto.randomUUID(),
    recipients: [
      { name: "Alex", email: "a@example.test" },
      { name: "Sam", email: "s@example.test" },
    ],
  });
  assert.equal(result.data.added, 2);
  const rev = (await current()).revision;
  const send = (scheduledAt) =>
    call("/send-purchased", {
      orderId: order.id,
      revision: rev,
      terms: true,
      confirmed: true,
      consentVersion: 1,
      scheduledAt,
    });
  const due = new Date(Date.parse(repo.now()) + 3600000).toISOString();
  const go = (at) =>
    call("/send-purchased", {
      orderId: order.id,
      revision: at,
      terms: true,
      confirmed: true,
      consentVersion: 1,
      scheduledAt: due,
    });
  assert.equal((await send("bad")).status, 422);
  const sent = await go(rev);
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal((await go(rev)).status, 409);
  assert.equal(
    (
      await repo.one(
        "SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient' AND state='pending' AND not_before=?",
        due,
      )
    ).n,
    2,
  );
  const mail = async () =>
    (await host.call("/api/direct/email/outbox")).data.messages.filter(
      (m) => m.kind === "recipient",
    );
  assert.equal((await mail()).length, 0);
  const before = (await host.call(base + "-orders/" + order.id)).data;
  assert.ok(before.items.every((item) => !item.path));
  const privateLink = await repo.one(
    "SELECT recipient_token_ciphertext FROM direct_cards WHERE status='sent' LIMIT 1",
  );
  assert.equal(
    (
      await f.other.call(
        "/api/direct/received/" +
          repo.decrypt(privateLink.recipient_token_ciphertext),
      )
    ).status,
    404,
  );
  repo.clock = () => new Date(due);
  assert.equal((await mail()).length, 2);
  const out = (await host.call(base + "-orders/" + order.id)).data;
  assert.equal(out.campaign.department, campaign.department);
  const path = "/api/direct/received/" + out.items[0].path.split("/").pop();
  const v = (await f.other.call(path)).data;
  assert.equal(v.company.name, campaign.company);
  assert.equal(v.senderName, 'Andrea');
  assert.equal((await rename(order.id, 'Late', 'Andrea')).status, 409);
  assert.ok(!JSON.stringify(v).includes(campaign.department));
  assert.equal(
    (await f.other.call(path + "/acknowledge", "POST", { actionToken: "bad" }))
      .status,
    403,
  );
  assert.equal(
    (
      await f.other.call(path + "/acknowledge", "POST", {
        actionToken: v.actionToken,
      })
    ).status,
    200,
  );
  assert.ok(
    (await host.call(base + "-orders/" + order.id)).data.items[0]
      .acknowledgedAt,
  );
}
