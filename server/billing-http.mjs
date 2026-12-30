import { fail, keys } from "./domain/events.mjs";
export async function billingHttp({
  billing,
  directBilling,cartBilling,
  app,
  session,
  jar,
  path,
  method,
  request,
  readBody,
  throttle,
}) {
  if (["/api/billing/stripe/webhook", "/api/billing/paypal/webhook"].includes(path)) {
    if (method !== "POST") fail(405, "Use POST for payment-provider events.");
    if (
      !/^application\/json(?:\s*;|$)/i.test(
        request.headers["content-type"] || "",
      )
    )
      fail(415, "Use a JSON payment-provider event.");
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 262144) fail(413, "Payment-provider event is too large.");
      chunks.push(Buffer.from(chunk));
    }
    if (path === "/api/billing/paypal/webhook") {
      const raw = Buffer.concat(chunks);
      const value = (await billing.paypalWebhook(raw, request.headers, {ignoreUnknown: !!directBilling}))
        ?? (await directBilling.paypalWebhook(raw, request.headers,{ignoreUnknown:!!cartBilling}))
        ?? (await cartBilling.paypalWebhook(raw,request.headers));
      if (directBilling) { await directBilling.direct.wake(); await directBilling.direct.flushDelivery(); }
      return {value};
    }
    const raw = Buffer.concat(chunks),
      signature = request.headers["stripe-signature"];
    const value =
      (await billing.webhook(raw, signature, {
        ignoreUnknown: !!directBilling,
      })) ?? (await directBilling.webhook(raw, signature,{ignoreUnknown:!!cartBilling}))
        ?? (await cartBilling.webhook(raw,signature));
    if (directBilling) {
      await directBilling.direct.wake();
      await directBilling.direct.flushDelivery();
    }
    return { value };
  }
  const guest = path.match(
    /^\/api\/invitations\/([A-Za-z0-9_-]{20,100})\/billing(\/.*)$/,
  );
  if (
    !guest &&
    !path.startsWith("/api/billing/") &&
    path !== "/api/admin/billing" &&
    path !== "/api/admin/billing/check"
  )
    return null;
  const actor = billing.actor(
    app,
    session,
    guest?.[1],
    jar.dcb_guest,
    request.headers["x-csrf-token"],
    method !== "GET",
  );
  throttle("billing:" + (actor.hostId || actor.guestId), 60);
  if (path === "/api/admin/billing/check") {
    app.requireOperator(session);
    if (method !== "GET") fail(405, "Use GET to inspect setup.");
    throttle("billing-check:" + actor.hostId, 3);
    return { value: await billing.inspectSetup(app, session) };
  }
  if (path === "/api/admin/billing") {
    if (!["GET", "PATCH"].includes(method)) fail(405, "Use GET or PATCH.");
    return {
      value: billing.operator(
        app,
        session,
        method === "PATCH" ? await readBody(request) : undefined,
      ),
    };
  }
  const operation = guest ? guest[2] : path.slice("/api/billing".length);
  if (!guest && operation === "/account" && method === "GET")
    return {
      value: billing.accountHistory(
        actor,
        new URL(request.url, "https://local.invalid").searchParams.get(
          "cursor",
        ),
      ),
    };
  if (!guest && operation === "/account/payment-methods" && method === "GET")
    return { value: await billing.accountPaymentMethods(app, session, actor) };
  if (!guest && operation === "/account/setup" && method === "POST") {
    const input = await readBody(request);
    keys(input, ["requestKey"]);
    throttle("billing-setup:" + actor.hostId, 6);
    return {value: await billing.accountSetup(app, session, actor, input.requestKey)};
  }
  if (!guest && operation === "/account/portal" && method === "POST") {
    keys(await readBody(request), []);
    throttle("billing-portal:" + actor.hostId, 6);
    return { value: await billing.accountPortal(app, session, actor) };
  }
  if (operation === "/quotes" && method === "POST")
    return {
      status: 201,
      value: {
        order: billing.quote(app, session, actor, await readBody(request)),
      },
    };
  const access = operation.match(/^\/access\/([a-zA-Z0-9-]{1,100})$/);
  if (access && method === "GET")
    return { value: billing.access(app, session, actor, access[1]) };
  const order = operation.match(
    /^\/orders\/([a-f0-9-]{36})(?:\/(checkout|book|capture))?$/,
  );
  if (order) {
    if (!order[2] && method === "GET")
      return { value: { order: await billing.status(actor, order[1]) } };
    if (order[2] === "book" && method === "GET")
      return { value: billing.book(app, session, actor, order[1]) };
    if (order[2] === "checkout" && method === "POST") {
      const input = await readBody(request);
      keys(input, ["provider"]);
      return { value: await billing.checkout(app, session, actor, order[1], input.provider) };
    }
    if (order[2] === "capture" && method === "POST") {
      keys(await readBody(request), []);
      return { value: await billing.capture(app, session, actor, order[1]) };
    }
  }
  fail(404, "Purchase endpoint not found.");
}
