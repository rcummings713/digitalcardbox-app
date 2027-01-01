import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setup, invitation, card, instant } from "./helpers.mjs";
import { stripeFixture } from "./billing-fixture.mjs";
import { createPromotion, listPromotions } from "../promotions.mjs";
import { authFixture } from "./auth-fixture.mjs";

const terms = (code, overrides = {}) => ({
  code, name: "Holiday card", kind: "price", value: 100, product: "premium-card",
  audience: "public", maxUses: 1,
  startsAt: new Date(instant.getTime() - 60000).toISOString(),
  endsAt: new Date(instant.getTime() + 60000).toISOString(),
  ...overrides,
});

async function fixture(t) {
  const stripe = stripeFixture();
  const f = await setup(t, { billingOptions: {...stripe.options, fetcher: stripe.fetcher} });
  const inv = await invitation(f);
  const create = async () => {
    const r = await f.guest.call(inv.path + "/cards", "POST", card(randomUUID()));
    assert.equal(r.status, 201);
    return r.data.entry.id;
  };
  const hostId = (await f.host.call("/api/session")).data.account.id;
  return {...f, stripe, hostId, create, prefix: inv.path + "/billing"};
}
test("holiday price is frozen, verified by Stripe and reported at the amount actually paid", async t => {
  const f = await fixture(t);
  createPromotion(f.repo, f.hostId, terms("HOLIDAY2026"));
  const id = await f.create();
  const q = {product:"premium-card", cardId:id, requestKey:randomUUID(), promotionCode:"holiday2026"};
  const quote = await f.guest.call(f.prefix + "/quotes", "POST", q);
  assert.equal(quote.status, 201, JSON.stringify(quote.data));
  assert.equal(quote.data.order.amountMinor, 100);
  assert.equal(quote.data.order.originalAmountMinor, 499);
  assert.equal((await f.guest.call(f.prefix + "/quotes", "POST", q)).data.order.id, quote.data.order.id);
  const another = await f.create();
  assert.equal((await f.guest.call(f.prefix + "/quotes", "POST", {...q, cardId:another, requestKey:randomUUID()})).status, 422);
  f.repo.run("UPDATE billing_promotions SET enabled=0 WHERE code='HOLIDAY2026'");
  const path = f.prefix + "/orders/" + quote.data.order.id;
  const checkout = await f.guest.call(path + "/checkout", "POST", {});
  assert.equal(checkout.status, 200, JSON.stringify(checkout.data));
  const stripeSession = f.stripe.pay();
  stripeSession.amount_total = 101;
  assert.equal((await f.stripe.webhook(f.base,"checkout.session.completed",stripeSession)).status, 409);
  stripeSession.amount_total = 100;
  assert.equal((await f.stripe.webhook(f.base,"checkout.session.completed",stripeSession)).status, 200);
  assert.equal((await f.guest.call(path)).data.order.entitled, true);
  const report = listPromotions(f.repo)[0];
  assert.equal(report.reserved, 1); assert.equal(report.completed, 1); assert.equal(report.gross_minor, 100);
});
test("zero-cost order requires a verified completed Stripe session and cannot use PayPal", async t => {
  const f = await fixture(t);
  createPromotion(f.repo, f.hostId, terms("COMPLIMENTARY", {value: 0}));
  const id = await f.create();
  const result = await f.guest.call(f.prefix + "/quotes", "POST", {product:"premium-card",cardId:id,requestKey:randomUUID(),promotionCode:"COMPLIMENTARY"});
  assert.equal(result.data.order.amountMinor, 0);
  const path = f.prefix + "/orders/" + result.data.order.id;
  assert.equal((await f.guest.call(path + "/checkout","POST",{provider:"paypal"})).status, 422);
  assert.equal((await f.guest.call(path + "/checkout","POST",{})).status, 200);
  assert.equal((await f.guest.call(path)).data.order.entitled, false);
  const session = f.stripe.pay();
  assert.equal(session.payment_intent,null);
  assert.equal((await f.stripe.webhook(f.base,"checkout.session.completed",session)).status, 200);
  assert.equal((await f.guest.call(path)).data.order.entitled, true);
  assert.equal((await f.guest.call(path)).data.order.status, "paid");
  assert.equal(listPromotions(f.repo)[0].gross_minor, 0);
});
test("internal code is rejected for public guests and owner configuration alone does not grant MFA", async t => {
  const f = await fixture(t);
  createPromotion(f.repo, f.hostId, terms("INTERNAL100", {kind:"percent",value:100,audience:"internal"}));
  const id = await f.create();
  assert.equal((await f.guest.call(f.prefix + "/quotes","POST",{product:"premium-card",cardId:id,requestKey:randomUUID(),promotionCode:"INTERNAL100"})).status, 422);
  assert.equal(f.repo.one("SELECT count(*) AS n FROM billing_promotion_redemptions").n,0);
  assert.equal((await f.host.call("/api/admin/promotions")).status,403);
  const auth = authFixture();
  const managed = await setup(t,{authOptions:auth.options,ownerSubject:auth.initial.id});
  const login = await managed.host.call("/api/auth/login","POST",{email:auth.initial.email,password:auth.initial.password});
  assert.equal(login.status,200);
  assert.equal((await managed.host.call("/api/admin/mfa")).data.role,"owner");
  assert.equal((await managed.host.call("/api/admin/promotions")).status,403);
  const other = auth.add("other@example.invalid");
  await managed.other.call("/api/auth/login","POST",{email:other.email,password:other.password});
  assert.equal((await managed.other.call("/api/admin/mfa")).status,403);
});

test("managed owner enrolls MFA, creates promotions and grants or revokes an independently verified developer", async t => {
  const auth = authFixture({mfa:true});
  const stripe = stripeFixture();
  const f = await setup(t,{authOptions:auth.options, ownerSubject:auth.initial.id, billingOptions:{...stripe.options,fetcher:stripe.fetcher}});
  const inv = await invitation(f);
  const signIn = async (agent,user) => {
    const login = await agent.call("/api/auth/login","POST",{email:user.email,password:user.password});
    assert.equal(login.status,200);
    return login.data.account.id;
  };
  await signIn(f.operator,auth.initial);
  const bulk="/api/admin/bulk-discounts";
  assert.equal((await f.operator.call(bulk)).status,403);
  assert.equal((await f.operator.call("/api/admin/promotions","POST",terms("UNVERIFIED"))).status,403);
  const verify = async agent => {
    const enroll = await agent.call("/api/admin/mfa","POST",{action:"enroll"});
    assert.equal(enroll.status,200,JSON.stringify(enroll.data));
    const factorId = enroll.data.factorId;
    assert.equal((await agent.call("/api/admin/mfa","POST",{action:"verify",factorId,code:"000000"})).status,401);
    assert.equal((await agent.call("/api/admin/mfa","POST",{action:"verify",factorId,code:"123456"})).status,200);
  };
  await verify(f.operator);
  const offer={label:"Party",steps:[{minQuantity:10,kind:"percent",value:10}],startsAt:instant.toISOString()};
  assert.equal((await f.operator.call(bulk,"POST",offer,{"x-csrf-token":"wrong"})).status,403);
  const saved=await f.operator.call(bulk,"POST",offer);
  assert.equal(saved.status,200,JSON.stringify(saved.data));
  const paused=await f.operator.call(bulk,"PATCH",{id:saved.data.discounts[0].id,enabled:false});
  assert.equal(paused.data.discounts[0].enabled,0);
  assert.equal((await f.operator.call("/api/admin/promotions","POST",terms("HOLIDAY2026"),{"x-csrf-token":"wrong"})).status,403);
  assert.equal((await f.operator.call("/api/admin/promotions","POST",terms("INTERNAL100",{kind:"percent",value:100,audience:"internal"}))).status,200);
  const dev = auth.add("new-developer@example.invalid");
  const devId = await signIn(f.other,dev);
  assert.equal((await f.other.call("/api/admin/mfa")).status,403);
  assert.equal((await f.operator.call("/api/admin/access","POST",{action:"grant",accountId:devId,expectedEmail:"wrong@example.test",expiresAt:new Date(instant.getTime()+60000).toISOString()})).status,422);
  assert.equal((await f.operator.call("/api/admin/access","POST",{action:"grant",accountId:devId,expectedEmail:dev.email,expiresAt:new Date(instant.getTime()+60000).toISOString()})).status,200);
  assert.equal((await f.other.call("/api/admin/mfa")).data.role,"developer");
  await verify(f.other);
  assert.equal((await f.other.call(bulk,"POST",offer)).status,403);
  assert.equal((await f.other.call("/api/admin/promotions","POST",terms("FORBIDDEN"))).status,403);
  assert.equal((await f.other.call("/api/admin/access","POST",{action:"grant",accountId:devId,expectedEmail:dev.email,expiresAt:new Date(instant.getTime()+60000).toISOString()})).status,403);
  await f.other.call(inv.path);
  const c = await f.other.call(inv.path + "/cards","POST",card(randomUUID()));
  assert.equal(c.status,201);
  const quote = await f.other.call(inv.path + "/billing/quotes","POST",{product:"premium-card",cardId:c.data.entry.id,requestKey:randomUUID(),promotionCode:"INTERNAL100"});
  assert.equal(quote.status,201,JSON.stringify(quote.data));
  assert.equal(quote.data.order.amountMinor,0);
  assert.equal((await f.operator.call("/api/admin/access","POST",{action:"revoke",accountId:devId})).status,200);
  assert.equal((await f.other.call("/api/admin/mfa")).status,403);
  assert.equal((await f.other.call(inv.path + "/billing/orders/" + quote.data.order.id + "/checkout","POST",{})).status,403);
});

test("Personal Card uses the same code and charges $1 on the current $2.99 collection", async t => {
  const stripe = stripeFixture({ cardPriceMinor: 299 });
  const f = await setup(t, { billingOptions: { ...stripe.options, cardPriceMinor: 299, fetcher: stripe.fetcher } });
  await f.host.login();
  const hostId = (await f.host.call("/api/session")).data.account.id;
  const { verifiedSender, directPayload } = await import("./direct-payment-fixture.mjs");
  createPromotion(f.repo, hostId, terms("PERSONAL1"));
  await verifiedSender(f.host);
  const c = await f.host.call("/api/direct/cards","POST",directPayload());
  assert.equal(c.status,201,JSON.stringify(c.data));
  const path = "/api/direct/cards/" + c.data.card.id;
  const result = await f.host.call(path + "/quote","POST",{promotionCode:"PERSONAL1"});
  assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal(result.data.order.amountMinor,100);
  assert.equal(result.data.order.originalAmountMinor,299);
  const orderPath = "/api/direct/orders/" + result.data.order.id;
  assert.equal((await f.host.call(orderPath+"/checkout","POST",{})).status,200);
  const settled = await stripe.webhook(f.base,"checkout.session.completed",stripe.pay());
  assert.equal(settled.status,200,JSON.stringify(settled.data));
  assert.equal(listPromotions(f.repo)[0].gross_minor,100);
});

test("a customer-specific promotion requires the intended managed account and pauses block new quotes", async t => {
  const auth = authFixture();
  const stripe = stripeFixture();
  const f = await setup(t,{authOptions:auth.options,billingOptions:{...stripe.options,fetcher:stripe.fetcher}});
  const inv = await invitation(f);
  const hostId = (await f.host.call("/api/session")).data.account.id;
  const customer = auth.add("selected-customer@example.invalid");
  const signedIn = await f.other.call("/api/auth/login","POST",{email:customer.email,password:customer.password});
  assert.equal(signedIn.status,200);
  createPromotion(f.repo,hostId,terms("SELECTED",{audience:"customer",targetAccountId:signedIn.data.account.id,maxUses:2}));
  const c = await f.guest.call(inv.path+"/cards","POST",card(randomUUID()));
  const prefix = inv.path+"/billing";
  assert.equal((await f.guest.call(prefix+"/quotes","POST",{product:"premium-card",cardId:c.data.entry.id,requestKey:randomUUID(),promotionCode:"SELECTED"})).status,422);
  await f.other.call(inv.path);
  const own = await f.other.call(inv.path+"/cards","POST",card(randomUUID()));
  const quote = await f.other.call(prefix+"/quotes","POST",{product:"premium-card",cardId:own.data.entry.id,requestKey:randomUUID(),promotionCode:"SELECTED"});
  assert.equal(quote.status,201,JSON.stringify(quote.data));
  assert.equal(quote.data.order.amountMinor,100);
  f.repo.run("UPDATE billing_promotions SET enabled=0 WHERE code='SELECTED'");
  const extra = await f.other.call(inv.path+"/cards","POST",card(randomUUID()));
  assert.equal((await f.other.call(prefix+"/quotes","POST",{product:"premium-card",cardId:extra.data.entry.id,requestKey:randomUUID(),promotionCode:"SELECTED"})).status,422);
});

test("replacing the owner subject removes access from an existing MFA session and requires the successor's own MFA", async t => {
  const { adminSession } = await import("../admin-access.mjs");
  const auth = authFixture({ mfa: true });
  const successor = auth.add("info@example.invalid");
  const f = await setup(t, { authOptions: auth.options, ownerSubject: auth.initial.id });
  const issuer = f.auth.provider.origin;
  async function login(agent, user) {
    const result = await agent.call("/api/auth/login", "POST", { email: user.email, password: user.password });
    assert.equal(result.status, 200);
    const host = result.data.account;
    const bridge = f.repo.one("SELECT token_hash FROM auth_sessions WHERE issuer=? AND subject=?", issuer, user.id);
    return { host, token_hash: bridge.token_hash };
  }
  const previous = await login(f.host, auth.initial);
  const next = await login(f.other, successor);
  const enroll = await f.host.call("/api/admin/mfa", "POST", { action: "enroll" });
  const verify = await f.host.call("/api/admin/mfa", "POST", { action: "verify", factorId: enroll.data.factorId, code: "123456" });
  assert.equal(verify.status, 200);
  const before = adminSession(f.repo, previous, issuer, auth.initial.id);
  assert.equal(before.adminRole, "owner");
  assert.equal(before.adminMfa, true);
  const after = adminSession(f.repo, before, issuer, successor.id);
  assert.equal(after.adminRole, null);
  assert.equal(after.adminMfa, false);
  const newOwner = adminSession(f.repo, next, issuer, successor.id);
  assert.equal(newOwner.adminRole, "owner");
  assert.equal(newOwner.adminMfa, false);
  assert.equal(adminSession(f.repo, next, issuer, successor.email).adminRole, null);
});

test("only a verified TEST account sees its own setup UID before owner provisioning", async t=>{
 for(const [environment,owner] of [["test",false],["test",true],["dev",false],["prod",false]]){
  const auth=authFixture();
  const f=await setup(t,{environment,authOptions:auth.options,ownerSubject:owner?auth.initial.id:""});
  assert.equal((await f.host.call("/api/session")).data.testAuthUid,undefined);
  assert.equal((await f.host.call("/api/auth/login","POST",{email:auth.initial.email,password:auth.initial.password})).status,200);
  const result=(await f.host.call("/api/session")).data;
  assert.equal(result.testAuthUid,environment==="test"&&!owner?auth.initial.id:undefined);
  if(!owner) assert.equal((await f.host.call("/api/admin/promotions")).status,403);
 }
});
