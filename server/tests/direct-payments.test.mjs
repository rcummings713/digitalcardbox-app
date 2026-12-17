import test, {before, after} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {setup} from "./helpers.mjs";
import {paypalFixture} from "./paypal-fixture.mjs";
import {stripeFixture} from "./billing-fixture.mjs";
import {billingOptions} from "../billing-options.mjs";
import {verifiedSender, directPayload as payload} from "./direct-payment-fixture.mjs";

const nativeFetch = globalThis.fetch;
before(() => { globalThis.fetch = (input, init) => {
 const url = new URL(typeof input === "string" ? input : input.url);
 if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Unmocked external request blocked by test fixture");
 return nativeFetch(input, init);
}; });
after(() => {globalThis.fetch = nativeFetch;});
async function ready(t,environment="dev",overrides={}) {
  const paypal=paypalFixture({liveMode:environment==="prod"}), stripe=stripeFixture({liveMode:environment==="prod"});
  const env={DCB_ENV:environment,BILLING_ENABLED:"true",DCB_LIVE_PAYMENTS_ENABLED:"true",STRIPE_MODE:environment==="prod"?"live":"sandbox",STRIPE_SECRET_KEY:stripe.options.secretKey,STRIPE_WEBHOOK_SECRET:stripe.options.webhookSecret,BILLING_RETURN_ORIGIN:paypal.options.returnOrigin,PAYPAL_ENVIRONMENT:environment==="prod"?"live":"sandbox",PAYPAL_CLIENT_ID:paypal.options.clientId,PAYPAL_CLIENT_SECRET:paypal.options.clientSecret,PAYPAL_WEBHOOK_ID:paypal.options.webhookId,PAYPAL_MERCHANT_ID:paypal.options.merchantId,STRIPE_PRICE_PREMIUM_CARD:stripe.options.priceIds["premium-card"],STRIPE_PRICE_BOOK_SMALL:stripe.options.priceIds["book-small"],STRIPE_PRICE_BOOK_MEDIUM:stripe.options.priceIds["book-medium"],STRIPE_PRICE_BOOK_LARGE:stripe.options.priceIds["book-large"]};
  const options=billingOptions({...env,...overrides});
  const f=await setup(t,{smsOptions:{mode:"outbox"},billingOptions:{...options,fetcher:async (url,init) => new URL(url).pathname === "/v1/customers" ? Response.json({id:"cus_direct_methods_fixture",livemode:environment === "prod"}) : stripe.fetcher(url,init),paypal:{...options.paypal,fetcher:paypal.options.fetcher}}});
  await verifiedSender(f.host);
  const made=await f.host.call("/api/direct/cards","POST",payload());
  assert.equal(made.status,201,JSON.stringify(made.data));
  const card=made.data.card;
  const quote=await f.host.call(`/api/direct/cards/${card.id}/quote`,"POST",{});
  assert.equal(quote.status,200,JSON.stringify(quote.data));
  return {...f,paypal,stripe,card,order:quote.data.order,path:`/api/direct/orders/${quote.data.order.id}`};
}
async function opened(t,environment="dev") {
 const f=await ready(t,environment);
 const result=await f.host.call(f.path+"/checkout","POST",{provider:"paypal"});
 assert.equal(result.status,200,JSON.stringify(result.data));
 f.providerOrder=[...f.paypal.sessions.values()][0];
 return f;
}
async function paid(t,environment="dev") {
 const f=await opened(t,environment); f.providerOrder.status="APPROVED";
 const response=await f.host.call(f.path+"/capture","POST",{});
 assert.equal(response.status,200,JSON.stringify(response.data));
 return f;
}
for(const environment of ["dev","test","prod"]) test(`${environment}: standalone PayPal requires explicit capture, never sends the card, and settles once`,async t=>{
 const f=await opened(t,environment);
 assert.equal(f.order.testMode,environment!=="prod");
 const request=f.paypal.calls.find(c=>c.path==="/v2/checkout/orders");
 assert.equal(request.json.payment_source.paypal.experience_context.return_url,f.paypal.options.returnOrigin+"/send?order="+f.order.id);
 f.providerOrder.status="APPROVED";
 const approval=await f.host.call(f.path);
 assert.equal(approval.data.card.order.entitled,false);
 assert.equal(approval.data.card.order.canCapture,true);
 assert.equal(f.paypal.captures.size,0);
 await f.other.call("/api/direct/session");
 assert.equal((await f.other.call(f.path+"/capture","POST",{})).status,404);
 const csrf=f.host.csrf;f.host.csrf="invalid";
 assert.equal((await f.host.call(f.path+"/capture","POST",{})).status,403);f.host.csrf=csrf;
 const capture=await f.host.call(f.path+"/capture","POST",{});
 assert.equal(capture.status,200,JSON.stringify(capture.data));
 assert.equal(capture.data.card.order.entitled,true);
 assert.equal(capture.data.card.status,"draft");
 const resource=f.paypal.captureResource(f.providerOrder.id),id="WH-DIRECT-REPLAY-12345";
 assert.equal((await f.paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",resource,{id})).status,200);
 assert.equal((await f.paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",resource,{id})).data.repeated,true);
 assert.equal(f.repo.one("SELECT count(*) n FROM billing_entitlements").n,0,"standalone grants never create event entitlements");
 assert.equal(f.repo.one("SELECT entitled FROM billing_direct_orders WHERE id=?",f.order.id).entitled,1);
 assert.equal(f.repo.one("SELECT count(*) n FROM direct_sms_outbox WHERE kind='recipient'").n,0);
 assert.equal((await f.host.call(`/api/direct/cards/${f.card.id}/send`,"POST",{confirmed:true})).status,200);
});

test("direct/event processor scopes, seller validation and active-provider locking cannot cross purchases",async t=>{
 const f=await opened(t);
 assert.equal((await f.host.call(f.path+"/checkout","POST",{provider:"stripe"})).status,409);
 f.providerOrder.status="APPROVED";
 f.providerOrder.purchase_units[0].payee.merchant_id="WRONGSELLER123";
 assert.equal((await f.host.call(f.path+"/capture","POST",{})).status,409);
 assert.equal(f.paypal.captures.size,0);
 f.providerOrder.purchase_units[0].payee.merchant_id=f.paypal.options.merchantId;
 const value=f.paypal.pay(),capture=f.paypal.captureResource(value.id);
 assert.equal((await f.paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",capture,{forged:true})).status,400);
 assert.equal(f.repo.one("SELECT entitled FROM billing_direct_orders WHERE id=?",f.order.id).entitled,0);
 assert.equal((await f.paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",capture)).status,200);
 assert.equal(f.repo.one("SELECT entitled FROM billing_direct_orders WHERE id=?",f.order.id).entitled,1);
});

test("a verified expired PayPal attempt permits a new standalone Stripe checkout",async t=>{
 const f=await opened(t);
 f.providerOrder.status="VOIDED";
 const status=await f.host.call(f.path);
 assert.equal(status.status,200);
 assert.equal(status.data.card.order.attemptState,"expired");
 const retry=await f.host.call(f.path+"/checkout","POST",{provider:"stripe"});
 assert.equal(retry.status,200,JSON.stringify(retry.data));
 assert.equal(retry.data.order.provider,"stripe");
 assert.equal(f.repo.one("SELECT count(*) n FROM billing_direct_attempts WHERE order_id=?",f.order.id).n,2);
 assert.equal(f.repo.one("SELECT count(*) n FROM billing_direct_attempts WHERE order_id=? AND state IN ('creating','open')",f.order.id).n,1);
});

test("operator original-method PayPal refund is authorized, replay-safe and terminal after a late completion",async t=>{
 const f=await paid(t),resource=f.paypal.captureResource(f.providerOrder.id);
 await f.operator.login("operator@digitalcardbox.test");
 const path=`/api/admin/direct-cards/${f.order.id}/refund`;
 const csrf=f.operator.csrf;f.operator.csrf="wrong";
 assert.equal((await f.operator.call(path,"POST",{})).status,403);f.operator.csrf=csrf;
 const refund=await f.operator.call(path,"POST",{});
 assert.equal(refund.status,200,JSON.stringify(refund.data));
 assert.equal(refund.data.order.status,"refunded");
 assert.equal(refund.data.order.entitled,false);
 assert.equal(f.paypal.issuedRefunds.size,1);
 assert.equal((await f.operator.call(path,"POST",{})).status,200);
 assert.equal(f.paypal.issuedRefunds.size,1);
 assert.equal((await f.paypal.webhook(f.base,"PAYMENT.CAPTURE.COMPLETED",resource)).status,200);
 const read=await f.host.call(f.path);
 assert.equal(read.data.card.order.status,"refunded");
 assert.equal(read.data.card.order.entitled,false);
 assert.equal(read.data.card.design.note,f.card.design.note);
 assert.equal(f.repo.one("SELECT count(*) n FROM billing_refunds").n,0);
 assert.equal(f.repo.one("SELECT count(*) n FROM billing_direct_refunds").n,1);
});

test("capture rechecks a revoked card after provider retrieval, even with approval",async t=>{
 const f=await opened(t);f.providerOrder.status="APPROVED";

 const old=f.paypal.calls.length;
 f.paypal.hooks.beforeOrderRead=()=> {
  f.repo.run("UPDATE direct_cards SET status='revoked' WHERE id=?",f.card.id);
  delete f.paypal.hooks.beforeOrderRead;
 };
 assert.equal((await f.host.call(f.path+"/capture","POST",{})).status,409);
 assert.equal(f.paypal.captures.size,0);
 assert(f.paypal.calls.length>old);
});

test("PayPal gifts accept only a reviewed exact PayPal.Me handle and remain previews in DEV",async t=>{
 const f=await ready(t);
 for(const identifier of ["https://evil.example","x?amount=10","foo/bar","@SomeHandle","x".repeat(21)]) {
  const result=await f.host.call("/api/direct/cards","POST",payload({gift:{service:"PayPal",kind:"handle",identifier,amountMinor:2500}}));
  assert.equal(result.status,422);
 }
 for (const [kind,identifier] of [["phone","+12025550122"],["email","recipient@example.test"]]) {
  assert.equal((await f.host.call("/api/direct/cards","POST",payload({gift:{service:"PayPal",kind,identifier,amountMinor:2500}}))).status,422);
 }
 const result=await f.host.call("/api/direct/cards","POST",payload({gift:{service:"PayPal",kind:"handle",identifier:"CardBoxPreview",amountMinor:2500}}));
 assert.equal(result.status,201,JSON.stringify(result.data));
 const c=result.data.card,path=`/api/direct/cards/${c.id}`;
 assert.equal((await f.host.call(path+"/handoff","POST",{revision:c.giftRevision})).status,409);
 assert.equal((await f.host.call(path+"/review-gift","POST",{revision:c.giftRevision,confirmed:true})).status,200);
 const handoff=await f.host.call(path+"/handoff","POST",{revision:c.giftRevision});
 assert.equal(handoff.status,200,JSON.stringify(handoff.data));
 assert.equal(handoff.data.fictional,true);assert.equal(handoff.data.url,null);
 assert.equal(f.repo.one("SELECT count(*) n FROM gift_intents").n,0);
});


for (const environment of ["dev","test","prod"]) test(`${environment}: standalone Stripe includes Amazon Pay only when activated`, async t => {
 for (const enabled of [false,true]) {
  const f=await ready(t,environment,{STRIPE_AMAZON_PAY_ENABLED:String(enabled)});
  const opened=await f.host.call(f.path+"/checkout","POST",{provider:"stripe"});
  assert.equal(opened.status,200,JSON.stringify(opened.data));
  const request=f.stripe.calls.find(x=>x.url.endsWith("/checkout/sessions") && x.method === "POST");
  const params=new URLSearchParams(request.body);
  assert.equal(params.get("allowed_payment_method_types[0]"),"card");
  assert.equal(params.get("allowed_payment_method_types[1]"),enabled?"amazon_pay":null);
  assert.equal(opened.data.order.testMode,environment!=="prod");
 }
});

test("standalone wallet migration preserves Stripe history, refund FKs, ciphertext and key",async t=>{
 const f=await ready(t);
 assert.equal((await f.host.call(f.path+"/checkout","POST",{provider:"stripe"})).status,200);
 const attempt=f.repo.one("SELECT * FROM billing_direct_attempts WHERE order_id=?",f.order.id);
 f.repo.run("INSERT INTO billing_direct_refunds VALUES(?,?,100,'usd','pending',?)","re_preserved_reference",attempt.id,f.repo.now());
 const before={attempts:f.repo.all("SELECT rowid,* FROM billing_direct_attempts"),refunds:f.repo.all("SELECT rowid,* FROM billing_direct_refunds"),order:f.repo.one("SELECT * FROM billing_direct_orders WHERE id=?",f.order.id),note:f.repo.one("SELECT note_ciphertext FROM direct_cards WHERE id=?",f.card.id)};
 f.repo.transaction(()=>{
  f.repo.run("DELETE FROM review_schema_versions WHERE version=11");
  f.repo.db.exec(readFileSync(new URL("../migrations/011-direct-payment-methods.sql",import.meta.url),"utf8"));
  f.repo.run("ALTER TABLE billing_direct_attempts ADD COLUMN host_customer_id TEXT");
 });
 assert.deepEqual(f.repo.all("SELECT rowid,* FROM billing_direct_attempts"),before.attempts);
 assert.deepEqual(f.repo.all("SELECT rowid,* FROM billing_direct_refunds"),before.refunds);
 assert.deepEqual(f.repo.one("SELECT * FROM billing_direct_orders WHERE id=?",f.order.id),before.order);
 assert.deepEqual(f.repo.one("SELECT note_ciphertext FROM direct_cards WHERE id=?",f.card.id),before.note);
 assert.deepEqual(f.repo.all("PRAGMA foreign_key_check"),[]);
 assert.equal((await f.host.call(f.path)).status,200,"retained encrypted checkout remains readable with the existing key");
});

test("an ambiguous PayPal refund retries its durable identity without refunding twice",async t=>{
 const f=await paid(t),actual=f.billing.paypal.fetcher;
 let lose=true;
 f.billing.paypal.fetcher=async (url,init)=>{
  const response=await actual(url,init);
  if(lose && url.endsWith("/refund")){lose=false;throw new Error("fixture response lost after refund");}
  return response;
 };
 await f.operator.login("operator@digitalcardbox.test");
 const path=`/api/admin/direct-cards/${f.order.id}/refund`;
 assert.equal((await f.operator.call(path,"POST",{})).status,503);
 assert.equal(f.paypal.issuedRefunds.size,1);
 assert.equal((await f.operator.call(path,"POST",{})).status,200);
 assert.equal(f.paypal.issuedRefunds.size,1);
 assert.equal(f.repo.one("SELECT count(*) n FROM billing_direct_refunds").n,1);
});
