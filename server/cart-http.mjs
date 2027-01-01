import {setCompanySender,issueSignup,joinSignup,availability,requestQuote,campaignSettings,campaignGate} from "./corporate.mjs";
import { checkedContacts } from "./contacts-service.mjs";
import { fail } from "./domain/events.mjs";
export async function cartHttp({
  cart,
  direct,
  s,
  path,
  method,
  request,
  readBody,
  jar,
  output,
  hostSession,
}) {
  const tail = path.slice("/api/direct/cart".length);
  const match = tail.match(
    /^\/(lines|recipients)\/([a-f0-9-]{36})(\/recipients)?$/,
  );
  const write = method !== "GET";
  const input = !write
    ? {}
    : method === "DELETE"
      ? {
          revision: request.headers["if-match"]
            ? Number(request.headers["if-match"])
            : undefined,
        }
      : await readBody(
          request,
          tail === "/invitations" ? 262144 : match?.[3] ? (method === "PATCH" && cart.current(s)?.campaign_ciphertext ? 8388608 : 131072) : 65536,
        );
  if (
    method === "POST" &&
    ["/invitations", "/send-free", "/checkout"].includes(tail)
  ) {
    if (
      tail !== "/checkout" ||
      cart.view(s).lines.some((l) => l.kind !== "card")
    ) {
      if (
        !hostSession?.host ||
        !hostSession.csrf_token ||
        request.headers["x-dcb-account-csrf"] !== hostSession.csrf_token
      )
        fail(403, "Confirm your signed-in host account.");
    }
    if (tail !== "/checkout" && (cart.view(s).prepaid || cart.view(s).campaign))
      fail(409, "Finish your purchased cards before adding invitations.");
    if (tail === "/invitations")
      return output(
        cart.repo.transaction(() =>
          cart.addInvitations(s, hostSession, input, request.headers.origin),
        ),
      );
    if (tail === "/send-free") {
      const result = cart.repo.transaction(() =>
        cart.sendFree(s, hostSession, input),
      );
      await cart.invitations.wake(1000);
      await cart.invitations.flush(direct);
      return output(result);
    }
  }
  if (match?.[3] && write)
    input.recipients = checkedContacts(
      cart.repo,
      hostSession,
      input.recipients,
    );
  const billing = cart.billing;
  if (tail === "/send-purchased" && method === "POST") {
    const result = cart.repo.transaction(() =>
      billing.sendPurchased(s, input, hostSession),
    );
    await direct.wake();
    await direct.flushDelivery();
    return output(result);
  }
  if (tail === "/quote" && method === "POST")
    return output(
      cart.repo.transaction(() =>
        billing.quoteCart(cart.view(s), input, hostSession),
      ),
    );
  if (tail === "/checkout" && method === "POST") {
    const result = await billing.start(s, input, hostSession);
    if (result.quote)
      return output(
        {
          ...result,
          error: {
            code: "price_changed",
            message: "Your price changed. Check the new total.",
          },
        },
        409,
      );
    return output(result);
  }
  if (tail === "/checkout/cancel" && method === "POST")
    return output(await billing.cancel(s));
  const order = tail.match(/^-orders\/([a-f0-9-]{36})(\/capture)?$/);
  if (order && ((!write && !order[2]) || (method === "POST" && order[2]))) {
    const value = write
      ? await billing.captureCart(s, order[1])
      : { order: await billing.status(s, order[1]) };
    await direct.wake();
    await direct.flushDelivery();
    return output(value);
  }
  let status = 200;
  const response = cart.repo.transaction(() => {
    if(tail==="/corporate" && !write) return availability(cart.repo,direct);
    if (tail === "/campaign-sender" && method === "POST") return setCompanySender(cart, s, input);
    if(tail==="/signup-link" && method==="POST") return issueSignup(cart,s,input);
    if(tail==="/join" && method==="POST") return joinSignup(cart,s,input);
    if(tail==="/inquiry" && method==="POST") return requestQuote(cart,s,input);
    if(tail==="/campaign" && method==="POST"){
      const campaign=campaignSettings(input.campaign);
      const before=cart.view(s);
      if(before.prepaid||before.lines.length||before.status!=="open")fail(409,"Finish your current cart before starting a corporate order.");
      campaignGate(cart.repo,direct,campaign.quantity);
      const line=cart.saveLine(s,null,{design:input.design,requestKey:input.requestKey},jar.dcb_studio);
      cart.repo.run("UPDATE direct_carts SET campaign_ciphertext=? WHERE id=?",cart.encode(campaign),cart.current(s).id);
      if(input.workEmail) cart.setSender(s,{name:campaign.company || "Card sender",email:input.workEmail});
      return line;
    }
    if (method === "POST" && tail === "/recover")
      return billing.recover(s, input);
    if (!write && !tail) {
      return cart.view(s);
    }
    if (tail === "/sender" && method === "PUT") return cart.setSender(s, input);
    if (tail === "/lines" && method === "POST") {
      status = 201;
      return cart.saveLine(s, null, input, jar.dcb_studio);
    }
    if (match) {
      const [, collection, id, add] = match;
      if (collection === "lines") {
        if(add){
          const view=cart.view(s);
          if(view.campaign&&!view.prepaid)fail(409,"Complete corporate checkout before assigning people.");
        }
        if (add && method === "PATCH") return cart.replacePeople(s, id, input);
        if (add && method === "POST") return cart.add(s, id, input);
        if (!add && method === "PATCH")
          return cart.saveLine(s, id, input, jar.dcb_studio);
        if (!add && method === "DELETE")
          return cart.removeLine(s, id, input.revision);
      } else if (!add && ["PATCH", "DELETE"].includes(method))
        return cart.editRecipient(s, id, input, method === "DELETE");
    }
    fail(404, "Cart action not found.");
  });
  return output(response, status);
}
