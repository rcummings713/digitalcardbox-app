import {orderHttp} from "./order-http.mjs";
import {cartHttp} from "./cart-http.mjs";
import { fail, keys } from "./domain/events.mjs";
export async function providerForm(request) {
  if (
    !/^application\/x-www-form-urlencoded(?:\s*;|$)/i.test(
      request.headers["content-type"] || "",
    )
  )
    fail(415, "Use a form-encoded message callback.");
  let size = 0;
  const chunks = [];
  for await (const c of request) {
    size += c.length;
    if (size > 32768) fail(413, "Message callback is too large.");
    chunks.push(Buffer.from(c));
  }
  const values = new URLSearchParams(Buffer.concat(chunks).toString("utf8")),
    params = {};
  for (const [k, v] of values) {
    if (k in params || k.length > 100 || v.length > 4096)
      fail(400, "Invalid message callback.");
    params[k] = v;
  }
  return params;
}
export async function directHttp({
  senderAccountId,
  cart,direct,bulkCart,
  app,
  hostSession,
  jar,
  path,
  method,
  request,
  response,
  readBody,
  cookie,
  secureCookies,
  send,
}) {
  if (
    !path.startsWith("/api/direct/") &&
    !path.startsWith("/api/admin/direct-cards")
  )
    return false;
  response.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  const output = (value, status = 200) => {
    const { cookieToken, ...safe } = value;
    if (cookieToken)
      response.setHeader(
        "Set-Cookie",
        cookie(
          "dcb_direct",
          cookieToken,
          "/api/direct",
          secureCookies,
          7 * 86400,
        ),
      );
    send(status, safe);
    return true;
  };
  if (
    ["/api/direct/sms/status", "/api/direct/sms/inbound"].includes(path) ||
    /^\/api\/direct\/sms\/status\/[a-f0-9-]{36}$/.test(path)
  ) {
    if (method !== "POST") fail(405, "Use POST.");
    const value = direct.callback(
      path,
      await providerForm(request),
      request.headers["x-twilio-signature"],
    );
    if (path.endsWith("/inbound")) {
      response.setHeader("Content-Type", "application/xml; charset=utf-8");
      response.statusCode = 200;
      response.end("<Response/>");
      return true;
    }
    return output(value);
  }
  if (path === "/api/admin/direct-cards/settings") {
    app.requireOperator(hostSession);
    if (method === "PATCH") {
      app.requireRecentAuthentication(hostSession);
      if (request.headers["x-csrf-token"] !== hostSession.csrf_token)
        fail(403, "Refresh your operator session.", "csrf_failed");
      const input = await readBody(request);
      keys(input, ["cardsEnabled", "smsEnabled"]);
      if (
        typeof input.cardsEnabled !== "boolean" ||
        typeof input.smsEnabled !== "boolean"
      )
        fail(422, "Choose explicit feature switches.");
      direct.repo.transaction(() => {
        direct.repo.run(
          "UPDATE runtime_settings SET value=? WHERE key='direct_cards_enabled'",
          input.cardsEnabled ? "1" : "0",
        );
        direct.repo.run(
          "UPDATE runtime_settings SET value=? WHERE key='direct_sms_enabled'",
          input.smsEnabled ? "1" : "0",
        );
      });
      if (input.smsEnabled) {
        await direct.wake();
        await direct.flushSms();
      }
    } else if (method !== "GET") fail(405, "Use GET or PATCH.");
    return output({
      cardsEnabled: direct.enabled(),
      smsEnabled: direct.enabled("direct_sms_enabled"),
    });
  }
  if (path === "/api/admin/direct-cards/search" && method === "POST") {
    app.requireOperator(hostSession);
    if (request.headers["x-csrf-token"] !== hostSession.csrf_token)
      fail(403, "Refresh your operator session.", "csrf_failed");
    const input = await readBody(request);
    keys(input, ["contact"]);
    return output(direct.billing.search(app, hostSession, input.contact));
  }
  const admin = path.match(
    /^\/api\/admin\/direct-cards(?:\/([a-f0-9-]{36})(?:\/(refund))?)?$/,
  );
  if (admin) {
    app.requireOperator(hostSession);
    if (
      method !== "GET" &&
      request.headers["x-csrf-token"] !== hostSession.csrf_token
    )
      fail(403, "Refresh your operator session.", "csrf_failed");
    if (admin[2] === "refund" && method === "POST") {
      keys(await readBody(request), []);
      return output({
        order: await direct.billing.refund(app, hostSession, admin[1]),
      });
    }
    if (method === "GET")
      return output(direct.billing.operator(app, hostSession, admin[1]));
    fail(405, "Use GET or POST.");
  }
  const received = path.match(
    /^\/api\/direct\/received\/([A-Za-z0-9_-]{43})(?:\/(art|opt-out|acknowledge))?$/,
  );
  if (received) {
    if (method === "GET" && received[2] === "art") {
      const a = direct.receiveArt(received[1]);
      response.statusCode = 200;
      response.setHeader("Content-Type", a.mime);
      response.end(await direct.repo.readArtwork(a.image));
      return true;
    }
    if (method === "GET" && !received[2])
      return output(direct.received(received[1]));
    if (bulkCart && method==="POST" && received[2]==="acknowledge"){
      const input=await readBody(request);
      return output(direct.repo.transaction(()=>direct.acknowledge(received[1],input)));
    }
    if (method === "POST" && received[2] === "opt-out")
      return output(
        direct.recipientOptOut(received[1], await readBody(request)),
      );
    fail(405, "Use the supported card action.");
  }
  if(!bulkCart && /^\/api\/direct\/cart(?:\/|$)/.test(path))fail(404,"Cart not found.");
  if(await orderHttp({cart,direct,app,hostSession,jar,path,method,request,response,readBody,cookie,secureCookies,output}))return true;
  const refund=path.match(/^\/api\/admin\/direct-cards\/cart-orders\/([a-f0-9-]{36})\/refund$/);
  if(refund&&method==="POST"){
    app.requireOperator(hostSession);
    if(request.headers["x-csrf-token"]!==hostSession.csrf_token)fail(403,"Refresh your operator session.","csrf_failed");
    const input=await readBody(request);
    return output({order:await cart.billing.refundItems(app,hostSession,refund[1],input.itemIds,input.unused===true)});
  }
  const existing = direct.session(jar.dcb_direct);
  if (path === "/api/direct/session" && method === "GET")
    return output(direct.start(jar.dcb_direct, request.socket.remoteAddress));
  const receipt = path.match(
    /^\/api\/direct\/receipt\/([A-Za-z0-9_-]{43})\/session$/,
  );
  if (receipt && method === "POST") {
    keys(await readBody(request), []);
    return output(
      direct.receipt(receipt[1], request.socket.remoteAddress, existing),
    );
  }
  const s = direct.requireSession(
    jar.dcb_direct,
    request.headers["x-csrf-token"],
    method !== "GET",
  );
  // The shared request gate verifies this origin against the request host first.
  // Use it for a local HTTPS tunnel as well as the hosted Worker.
  const deploymentOrigin = request.headers.origin;
  if (
    direct.sms.mode === "twilio" &&
    direct.sms.origin !== deploymentOrigin &&
    method === "POST" &&
    path === "/api/direct/verification"
  )
    fail(503, "Text delivery is not configured for this website address.");
  if(/^\/api\/direct\/cart(?:-orders\/|\/|$)/.test(path))return cartHttp({cart,direct,s,path,method,request,readBody,jar,output,hostSession});
  if (path === "/api/direct/session/new" && method === "POST") {
    keys(await readBody(request), []);
    return output(direct.newSession(request.socket.remoteAddress));
  }
  if (path === "/api/direct/verification" && method === "POST")
    return output(
      await direct.requestCode(
        s,
        await readBody(request),
        request.socket.remoteAddress,
      ),
    );
  if (path === "/api/direct/verification/confirm" && method === "POST")
    return output(direct.verifyCode(s, await readBody(request)));
  if (path === "/api/direct/email/verification" && method === "POST") {
    if (direct.emailDelivery.mode === "resend" && direct.emailDelivery.publicOrigin !== deploymentOrigin) fail(503, "Email delivery is not configured for this website address.");
    return output(await direct.requestEmailCode(s, await readBody(request), request.socket.remoteAddress));
  }
  if (path === "/api/direct/email/verification/confirm" && method === "POST")
    return output(direct.verifyEmailCode(s, await readBody(request)));
  if (path === "/api/direct/email/outbox" && method === "GET")
    return output(direct.emailOutbox(s));
  if (path === "/api/direct/outbox" && method === "GET")
    return output(direct.outbox(s));
  if (path === "/api/direct/cards" && method === "POST")
    return output(
      { card: direct.create(s, await readBody(request), jar.dcb_studio) },
      201,
    );
  const card = path.match(
    /^\/api\/direct\/cards\/([a-f0-9-]{36})(?:\/(review-gift|handoff|send|quote|art|refund-request|revoke))?$/,
  );
  if (card) {
    const c = direct.own(s, card[1]);
    if (method === "GET" && !card[2]) return output({ card: direct.view(c) });
    if (method === "GET" && card[2] === "art") {
      const a = direct.studio.directArtwork(c.id);
      response.statusCode = 200;
      response.setHeader("Content-Type", a.mime);
      response.end(await direct.repo.readArtwork(a.image));
      return true;
    }
    if (method !== "POST") fail(405, "Use POST.");
    const input = await readBody(request);
    if (card[2] === "review-gift")
      return output({ card: direct.reviewGift(s, c.id, input) });
    if (card[2] === "handoff") return output(direct.handoff(s, c.id, input));
    if (card[2] === "send") {
      if (c.delivery_channel !== "email" && direct.sms.mode === "twilio" && direct.sms.origin !== deploymentOrigin) fail(503, "Text delivery is not configured for this website address.");
      if (c.delivery_channel === "email" && direct.emailDelivery.mode === "resend" && direct.emailDelivery.publicOrigin !== deploymentOrigin) fail(503, "Email delivery is not configured for this website address.");
      return output({ card: await direct.send(s, c.id, input, senderAccountId) });
    }
    if (card[2] === "refund-request")
      return output({ card: direct.refundRequest(s, c.id, input) });
    if (card[2] === "quote") {
      keys(input, ["promotionCode"]);
      return output({ order: direct.billing.quoteDirect(s, c, input, hostSession) });
    }
    if (card[2] === "revoke") {
      keys(input, []);
      return output({ card: direct.revoke(s, c.id) });
    }
  }
  const order = path.match(
    /^\/api\/direct\/orders\/([a-f0-9-]{36})(?:\/(checkout|capture))?$/,
  );
  if (order) {
    const o = direct.billing.records.order(order[1]);
    if (!o) fail(404, "Purchase not found.");
    const c = direct.own(s, o.card_id),
      actor = direct.actor(s, c);
    if (method === "POST" && order[2] === "checkout") {
      const input = await readBody(request);
      keys(input, ["provider"]);
      return output(
        await direct.billing.checkout(app, hostSession, {...actor, ...(hostSession ? {hostId: hostSession.host.id} : {})}, o.id, input.provider),
      );
    }
    if (method === "POST" && order[2] === "capture") {
      keys(await readBody(request), []);
      const result = await direct.billing.capture(app, hostSession, actor, o.id);
      await direct.wake(); await direct.flushDelivery();
      return output({card: {...direct.view(direct.own(s, c.id)), order: result.order}});
    }
    if (method === "GET" && !order[2]) {
      const status = await direct.billing.status(actor, o.id);
      await direct.wake();
      await direct.flushDelivery();
      return output({ card: {...direct.view(direct.own(s, c.id)), order: status} });
    }
  }
  fail(404, "Standalone card endpoint not found.");
}
