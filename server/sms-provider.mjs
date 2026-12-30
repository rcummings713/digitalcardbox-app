import { rateLimited } from "./delivery.mjs";
import { createHmac, timingSafeEqual } from "node:crypto";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import { fail } from "./domain/events.mjs";
export function smsOptions(env = {}, hosted = false) {
  const mode =
    env.DCB_SMS_MODE || (!hosted || env.DCB_ENV === "dev" ? "outbox" : "off");
  return {
    mode,
    accountSid: env.TWILIO_ACCOUNT_SID || "",
    authToken: env.TWILIO_AUTH_TOKEN || "",
    messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID || "",
    publicOrigin:
      env.DCB_SMS_PUBLIC_ORIGIN ||
      (hosted && mode === "outbox"
        ? env.DCB_AUTH_ORIGIN || env.BILLING_RETURN_ORIGIN || ""
        : ""),
    viralApproved: env.DCB_SMS_VIRAL_APPROVED === "true",
    dailySegments: Number(env.DCB_SMS_DAILY_SEGMENTS || 1500),
    maxPerOrder: env.DCB_SMS_MAX_PER_ORDER
      ? Number(env.DCB_SMS_MAX_PER_ORDER)
      : Infinity,
    origins: (env.DCB_SMS_ORIGINS ?? "typed,pasted,opted_in")
      .split(",")
      .map((s) => s.trim()),
    testRecipientsOnly: hosted,
  };
}
export class SmsProvider {
  constructor({
    mode = "off",
    accountSid = "",
    authToken = "",
    messagingServiceSid = "",
    publicOrigin = "",
    viralApproved = false,
    dailySegments = 1500,
    maxPerOrder = Infinity,
    origins = ["typed", "pasted", "opted_in"],
    testRecipientsOnly = false,
    fetcher = (...a) => fetch(...a),
  } = {}) {
    Object.assign(this, {
      mode,
      accountSid,
      authToken,
      messagingServiceSid,
      viralApproved,
      dailySegments:
        Number.isSafeInteger(dailySegments) && dailySegments > 0
          ? dailySegments
          : 0,
      maxPerOrder:
        maxPerOrder === Infinity || Number.isSafeInteger(maxPerOrder)
          ? maxPerOrder
          : 0,
      origins,
      testRecipientsOnly,
      fetcher,
    });
    try {
      const u = new URL(publicOrigin);
      if (
        u.origin === publicOrigin &&
        !u.username &&
        !u.password &&
        (u.protocol === "https:" ||
          (u.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(u.hostname)))
      )
        this.origin = u.origin;
    } catch {}
  }
  get credentialsConfigured() {
    return (
      /^AC[a-fA-F0-9]{32}$/.test(this.accountSid) &&
      this.authToken.length >= 20 &&
      /^MG[a-fA-F0-9]{32}$/.test(this.messagingServiceSid) &&
      !!this.origin
    );
  }
  get configured() {
    return (
      this.mode === "outbox" ||
      (this.mode === "twilio" &&
        this.credentialsConfigured &&
        this.viralApproved)
    );
  }
  allowsDestination(to) {
    if (this.mode !== "twilio") return true;
    const phone = parsePhoneNumberFromString(to, { extract: false });
    return (
      phone?.country === "US" &&
      ["FIXED_LINE", "MOBILE", "FIXED_LINE_OR_MOBILE", "VOIP"].includes(
        phone.getType(),
      )
    );
  }
  async send(to, body, id, callbackPath = "/api/direct/sms/status/" + id) {
    if (!this.configured)
      fail(
        503,
        "Text delivery needs the site owner’s SMS setup.",
        "sms_unavailable",
      );
    if (this.mode === "outbox")
      return { sid: "OUTBOX_" + id.replaceAll("-", ""), state: "accepted" };
    if (!this.allowsDestination(to))
      return { state: "failed", errorCode: "sms_destination_unsupported" };
    let response;
    try {
      response = await this.fetcher(
        `https://api.twilio.com/2010-04-01/Accounts/${this.accountSid}/Messages.json`,
        {
          method: "POST",
          redirect: "manual",
          headers: {
            Authorization:
              "Basic " +
              Buffer.from(this.accountSid + ":" + this.authToken).toString(
                "base64",
              ),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            To: to,
            MessagingServiceSid: this.messagingServiceSid,
            Body: body,
            StatusCallback: this.origin + callbackPath,
          }).toString(),
          signal: AbortSignal.timeout(10000),
        },
      );
    } catch {
      return { state: "uncertain", errorCode: "network_outcome_unknown" };
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      return { state: "uncertain", errorCode: "unexpected_redirect" };
    }
    const raw = await response.text();
    if (response.status === 429) return rateLimited(response, raw);
    if (raw.length > 32768)
      return { state: "uncertain", errorCode: "unexpected_response" };
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return { state: "uncertain", errorCode: "unexpected_response" };
    }
    if (!response.ok)
      return {
        state: response.status >= 500 ? "uncertain" : "failed",
        errorCode: String(data.code || "provider_rejected").slice(0, 80),
      };
    if (!/^SM[a-fA-F0-9]{32}$/.test(data.sid || ""))
      return { state: "uncertain", errorCode: "missing_message_reference" };
    return { sid: data.sid, state: "accepted" };
  }
  verify(path, params, signature) {
    if (
      !this.credentialsConfigured ||
      typeof signature !== "string" ||
      signature.length > 100
    )
      fail(403, "Invalid message-provider signature.");
    const input =
      this.origin +
      path +
      Object.keys(params)
        .sort()
        .map((k) => k + params[k])
        .join("");
    const actual = createHmac("sha1", this.authToken)
      .update(input)
      .digest("base64");
    const a = Buffer.from(actual),
      b = Buffer.from(signature);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      fail(403, "Invalid message-provider signature.");
    if (
      params.AccountSid !== this.accountSid ||
      (params.MessagingServiceSid &&
        params.MessagingServiceSid !== this.messagingServiceSid)
    )
      fail(403, "Message provider does not match.");
  }
}
