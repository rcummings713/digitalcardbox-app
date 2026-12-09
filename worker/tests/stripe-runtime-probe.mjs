import { createHmac } from "node:crypto";
import { SmsProvider } from "../../server/sms-provider.mjs";
import { MediaService } from "../../server/media-service.mjs";
import { AuthProvider } from "../../server/auth-provider.mjs";
export { ReviewStore } from "../index.mjs";
import { PayPalProvider } from "../../server/paypal-provider.mjs";
import { StripeProvider } from "../../server/stripe-provider.mjs";
const setup = {
  secretKey: "sk_test_runtime_fixture_only",
  webhookSecret: "whsec_runtime_fixture_only",
  returnOrigin: "https://example.com",
};
export default {
  async fetch() {
    let calls = 0;
    const provider = new StripeProvider({
      ...setup,
      fetcher: async (input, init) => {
        // This is the real workerd Request constructor, with no vendor request.
        const request = new Request(input, init);
        calls++;
        if (request.redirect !== "manual")
          throw new Error("Provider redirects must not be followed");
        return Response.json({ id: "price_fixture" });
      },
    });
    const price = await provider.api("prices/price_fixture");
    const redirect = new StripeProvider({
      ...setup,
      fetcher: async (input, init) => {
        new Request(input, init);
        calls++;
        return new Response(null, {
          status: 302,
          headers: { location: "https://untrusted.invalid" },
        });
      },
    });
    let rejected = false;
    try {
      await redirect.api("prices/price_fixture");
    } catch (error) {
      rejected = error.code === "stripe_redirect_rejected";
    }
    let artworkRequestAccepted = false,
      authRequestAccepted = false;
    const nativeFetch = async (input, init) => {
      const request = new Request(input, init);
      if (request.redirect !== "manual")
        throw new Error("Credentials must not follow redirects");
      return Response.json({ ok: true });
    };
    const media = new MediaService(null, {
      apiKey: "sk-runtime-fixture",
      fetcher: nativeFetch,
    });
    artworkRequestAccepted =
      (
        await media.call("moderations", {
          input: "Safe stationery",
          model: "omni-moderation-latest",
        })
      ).ok === true;
    const auth = new AuthProvider({
      url: "https://auth.fixture.invalid",
      publishableKey: "sb_publishable_native_fixture",
      fetcher: nativeFetch,
    });
    authRequestAccepted = (await auth.call("settings")).ok === true;
    const sms = new SmsProvider({
      mode: "twilio",
      accountSid: "AC" + "a".repeat(32),
      authToken: "private-runtime-fixture-only",
      messagingServiceSid: "MG" + "b".repeat(32),
      publicOrigin: "https://example.com",
      viralApproved: true,
      fetcher: async (input, init) => {
        const r = new Request(input, init);
        if (r.redirect !== "manual")
          throw new Error("SMS credentials must not follow redirects");
        return Response.json({ sid: "SM" + "c".repeat(32) });
      },
    });
    const delivered = await sms.send(
      "+12025550122",
      "A private test card.",
      "runtime-id",
    );
    const path = "/api/direct/sms/inbound",
      params = {
        AccountSid: sms.accountSid,
        From: "+12025550122",
        Body: "STOP",
      };
    const sig = createHmac("sha1", sms.authToken)
      .update(
        sms.origin +
          path +
          Object.keys(params)
            .sort()
            .map((k) => k + params[k])
            .join(""),
      )
      .digest("base64");
    sms.verify(path, params, sig);
    const paypalOptions = {
      environment: "sandbox", clientId: "sandbox-runtime-client", clientSecret: "sandbox-runtime-secret",
      webhookId: "WEBHOOK12345", merchantId: "MERCHANT12345", returnOrigin: "https://example.com",
    };
    const paypal = new PayPalProvider({ ...paypalOptions, fetcher: async (input, init) => {
      const request = new Request(input, init);
      if (request.redirect !== "manual" || new URL(request.url).origin !== "https://api-m.sandbox.paypal.com")
        throw new Error("PayPal must retain fixed sandbox request options");
      return Response.json(request.url.endsWith("/oauth2/token")
        ? { access_token: "sandbox-runtime-token-123456789", token_type: "Bearer", expires_in: 3600 }
        : { id: "PAYPALORDER12345" });
    } });
    const paypalNativeRequestAccepted = (await paypal.session("PAYPALORDER12345")).id === "PAYPALORDER12345";
    const paypalRedirect = new PayPalProvider({ ...paypalOptions, fetcher: async (input, init) => {
      new Request(input, init);
      return new Response(null, { status: 302, headers: { location: "https://untrusted.invalid" } });
    } });
    let paypalRedirectRejected = false;
    try { await paypalRedirect.session("PAYPALORDER12345"); }
    catch (error) { paypalRedirectRejected = error.code === "paypal_redirect_rejected"; }

    return Response.json({
      paypalNativeRequestAccepted,
      paypalRedirectRejected,
      smsRequestAccepted: delivered.state === "accepted",
      artworkRequestAccepted,
      authRequestAccepted,
      nativeRequestAccepted: price.id === "price_fixture",
      redirectRejected: rejected,
      calls,
    });
  },
};
