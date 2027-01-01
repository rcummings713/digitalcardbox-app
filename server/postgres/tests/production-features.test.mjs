import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { fixture } from "./helpers.mjs";
import { authFixture } from "../../tests/auth-fixture.mjs";
import { unusedChecks, makeCart } from "../../tests/cart-payment-fixture.mjs";
import { createDesign } from "../../../src/modules/design/contracts.ts";
import { guestConsent } from "../../guest-details.mjs";

async function login(agent, user) {
  const result = await agent.call("/api/auth/login", "POST", {
    email: user.email, password: user.password,
  });
  assert.equal(result.status, 200);
  return result.data.account.id;
}

test("production cart, guest collection and sent history can be switched off independently of account access", async t => {
  const auth = authFixture();
  const f = await fixture(t, { authOptions: auth.options, productionRuntime: { env: {} } });
  const config = (await f.guest.call("/api/config")).data;
  assert.equal(config.bulkCart, false);
  assert.equal(config.guestDetails, false);
  assert.ok(!config.sentHistory);
  await login(f.host, auth.initial);
  assert.notEqual((await f.host.call("/api/direct/history")).status, 200);
  assert.equal((await f.host.call("/api/host/events/" + randomUUID() + "/details")).status, 404);
});

test("production guest links accept real address formats and require event consent again at SMS dispatch", async t => {
  const auth = authFixture();
  const sent = [];
  const localFetch = fetch;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const target = new URL(url);
    if (target.hostname === "127.0.0.1") return localFetch(url, init);
    assert.equal(target.hostname, "api.twilio.com");
    sent.push(new URLSearchParams(init.body));
    return Response.json({ sid: "SM" + randomUUID().replaceAll("-", "") });
  });
  const f = await fixture(t, {
    authOptions: auth.options,
    productionRuntime: { env: {
      DCB_BULK_CART: "true", DCB_SENT_HISTORY: "true", DCB_GUEST_DETAILS: "true",
      DCB_SMS_MODE: "twilio", DCB_SMS_PUBLIC_ORIGIN: "https://qa.example.test",
      DCB_INVITATION_SMS_ENABLED: "true", DCB_SMS_VIRAL_APPROVED: "true",
      TWILIO_ACCOUNT_SID: "AC" + "a".repeat(32), TWILIO_AUTH_TOKEN: randomUUID(),
      TWILIO_MESSAGING_SERVICE_SID: "MG" + "b".repeat(32),
    }},
  });
  const config = (await f.host.call("/api/config")).data;
  assert.ok(config.bulkCart && config.sentHistory && config.guestDetails);
  assert.equal(config.reviewSessions, false);
  assert.equal(config.googleContacts, false);
  await login(f.host, auth.initial);
  assert.deepEqual((await f.host.call("/api/direct/history")).data.cards, []);
  assert.equal((await f.guest.call("/api/direct/history")).status, 401);
  const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  // Choose a zone that is currently outside quiet hours.
  const timezone = new Date().getUTCHours() >= 9 && new Date().getUTCHours() < 21 ? "UTC" : "Etc/GMT-12";
  const created = await f.host.call("/api/host/events", "POST", {
    title: "Private celebration", hosts: "Test host", type: "Wedding", timezone, date, status: "published",
  });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const { event } = created.data;
  const root = "/api/host/events/" + event.id;
  const details = root + "/details";
  const first = await f.host.call(details, "POST", {action:"create", revision:0});
  assert.equal(first.status, 200, JSON.stringify(first.data));
  const publicPath = "/api" + first.data.path;
  const info = (await f.guest.call(publicPath)).data;
  assert.equal(info.consent, guestConsent);
  assert.equal(info.testOutbox, false);
  assert.equal((await f.guest.call(details)).status, 401);
  for (const [name, phone, allowSms] of [
    ["Jo", "2025550121", true], ["Sam", "2025550122", true], ["Liz", "2025550123", false],
  ]) {
    const result = await f.guest.call(publicPath, "POST", {name, email: name+"@example.org", phone, allowSms});
    assert.equal(result.status, 202, JSON.stringify(result.data));
  }
  const {contacts} = (await f.host.call(details)).data;
  assert.equal(contacts.find(c=>c.name==="Liz").phone, "");
  const chosen = contacts.filter(c=>c.phone);
  assert.equal(chosen.length, 2);
  const path = root + "/stationery";
  const saved = await f.host.call(path, "POST", {
    name: "Test invitation", kind: "invitation", design: createDesign("invitation","Wedding"),
  });
  const version = { designId: saved.data.id, designRevision: 1 };
  assert.equal((await f.host.call(path+"/select", "POST", {...version,eventRevision:event.revision})).status, 200);
  const recipients = chosen.map(c=>({name:c.name,source:"guest",phone:c.phone,phoneOrigin:"opted_in",guestContactId:c.id,smsSelected:true}));
  const payload = { ...version, requestKey: randomUUID(), recipients, terms: true, confirmed: true, smsConsent: true };
  const send = (extra={})=>f.host.call(path+"/send","POST",{...payload,...extra});
  assert.equal((await send()).status,403);
  for (const contact of chosen)
    assert.equal((await f.host.call(details,"POST",{action:"add",revision:1,contactId:contact.id})).status,200);
  assert.equal((await send({smsConsent:false})).status,422);
  assert.equal((await send({recipients:[{...recipients[0],phone:"+12025550130"}]})).status,403);
  const accepted = await send();
  assert.equal(accepted.status,202,JSON.stringify(accepted.data));
  assert.equal((await send()).status,200);
  assert.equal(sent.length,0);
  await f.repo.run("UPDATE event_contacts SET consent_text=? WHERE id=?", "expired consent", chosen[0].id);
  await f.production.flushInvitations();
  await f.production.flushInvitations();
  assert.equal(sent.length,1);
  assert.equal(sent[0].get("To"),chosen[1].phone);
  assert.match(sent[0].get("Body"),/STOP/);
  assert.match(sent[0].get("StatusCallback"),/^https:\/\/qa\.example\.test\/api\/stationery\/sms\/status\//);
  const states=await f.repo.all("SELECT state FROM invitation_messages WHERE event_id=?",event.id);
  assert.deepEqual(states.map(s=>s.state).sort(),["accepted","cancelled"]);
});

test("paid group cards link only to their verified sender and disappear on revocation", async t => {
  const auth = authFixture();
  const sender = auth.add("alex@example.test");
  const f = await makeCart(t, (t, options)=>fixture(t, { ...options, authOptions: auth.options, sentHistory:true }), 3, 2);
  const history = "/api/direct/history";
  const order = await f.checkout();
  const paid = await f.stripe.webhook(f.base, "checkout.session.completed", f.stripe.pay());
  assert.equal(paid.status, 200);
  const { host, other, guest } = f;
  await login(other, sender);
  await other.call(history, "POST", {});
  assert.deepEqual((await other.call(history)).data.cards, []);
  await login(host, sender);
  assert.equal((await host.call(history, "POST", {})).status, 200);
  const page = (await other.call(history)).data;
  assert.equal(page.cards.length,3);
  assert.ok(page.cards.every(c=>c.sentAt && c.recipientName));
  const id = page.cards[0].id;
  assert.deepEqual(Object.keys((await other.call(history+"/"+id)).data).sort(),["design","senderName"]);
  await login(guest,auth.initial);
  assert.equal((await guest.call(history+"/"+id)).status,404);
  assert.equal((await guest.call(history+"/"+id+"/art")).status,404);
  await f.repo.run("UPDATE direct_cards SET status='revoked' WHERE id=?", id);
  assert.equal((await other.call(history+"/"+id)).status,404);
  assert.equal((await other.call(history)).data.cards.length,2);
  assert.equal(order.amountMinor,897);
});

test("PostgreSQL prepaid cart waits for explicit delivery and rejects replay", async t => {
  const { host, stripe, base, input, cart, checkout, repo } = await makeCart(t, fixture, 1);
  const path = "/api/direct/cart";
  const line = cart.lines[0];
  await host.call(path + "/recipients/" + line.recipients[0].id, "DELETE");
  const current = async () => (await host.call(path)).data;
  const order = await checkout({ purchaseQuantity: 1, revision: (await current()).revision, confirmed: false });
  const result = await stripe.webhook(base, "checkout.session.completed", stripe.pay());
  assert.equal(result.status, 200, JSON.stringify(result.data));
  assert.equal((await current()).prepaid.id, order.id);
  const count = async () => (await repo.one("SELECT count(*) n FROM direct_email_outbox WHERE kind='recipient'")).n;
  assert.equal(await count(), 0);
  await host.call(path + "/lines/" + line.id + "/recipients", "POST", {
    requestKey: randomUUID(), recipients: [{ name: "Alex", email: "friend@example.test" }],
  });
  const send = { revision: (await current()).revision, orderId: order.id, confirmed: true, terms: true, consentVersion: input.consentVersion };
  const sent = await host.call(path + "/send-purchased", "POST", send);
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal((await host.call(path + "/send-purchased", "POST", send)).status, 409);
  assert.equal(await count(), 1);
});
for(const provider of ['stripe','paypal']) test('prepaid cart recovery and unused refund via '+provider,t=>unusedChecks(t,fixture,provider));

import {corporateJourney} from "../../tests/corporate-fixture.mjs";
test("PostgreSQL corporate checkout and scheduled delivery",t=>corporateJourney(t,fixture));
