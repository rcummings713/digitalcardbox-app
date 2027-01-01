import {detailsHttp} from "./guest-details.mjs";
import { googleHttp,expireImports } from "./google-contacts.mjs";
import {contactsHttp} from "./contacts-http.mjs";
import {liveDiscount} from "./bulk-discounts.mjs";
import {CartBillingService} from "./cart-billing.mjs";
import { CartService } from "./cart-service.mjs";
import {emailStatusHttp} from "./email-status-http.mjs";
import {bulkOptions} from "./send-limits.mjs";
import { publicTemplates, studioPath } from "./designer-studio.mjs";
import { maxStudioUploadRequest } from "./studio-upload.mjs";
import { DirectService } from "./direct-service.mjs";
import { DirectBillingService } from "./direct-billing.mjs";
import { directHttp, providerForm } from "./direct-http.mjs";
import { CompositionDrafts } from "./composition-drafts.mjs";
import { CardDraftService } from "./card-drafts.mjs";
import { InvitationService } from "./invitation-service.mjs";
import { VaultService } from "./vault-service.mjs";
import { AuthService } from "./auth-service.mjs";
import { authHttp } from "./auth-http.mjs";
import { BillingService } from "./billing-service.mjs";
import { adminHttp, adminSession } from "./admin-access.mjs";
import { billingHttp } from "./billing-http.mjs";
import { StudioService } from "./studio-service.mjs";
import { MediaService } from "./media-service.mjs";
import { createServer } from "node:http";
import { ReviewApplication } from "./application.mjs";
import { publicHost, hash } from "./domain/identity.mjs";
import { LocalTestIdentity } from "./adapters/test-identity.mjs";
import { Problem, fail, keys, shiftDays, dayInZone, windowFor } from "./domain/events.mjs";
const HOST_COOKIE = "dcb_host";

// Storage can refuse a running query or the Worker can fail to open the
// object. Distinguish a daily DEV allowance from the short upload throttle.
export function devStorageLimit(error) {
  if (!/Exceeded allowed rows (?:read|written) in Durable Objects free tier/i.test(error?.message ?? "")) return;
  return { code: "daily_storage_limit", message: "DEV has reached its daily database limit. Try again after 00:00 UTC." };
}
function cookies(request) {
  return Object.fromEntries(
    (request.headers.cookie || "")
      .split(";")
      .map((s) => s.trim().split(/=(.*)/s))
      .filter((p) => p[0] && p[1]),
  );
}
function cookie(name, value, path, secure, maxAge = 28800) {
  return `${name}=${value}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}
async function body(request, maxBytes = 32768) {
  if (
    !/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] || "")
  )
    fail(415, "Use JSON for this request.");
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBytes) fail(413, "This request is too large.");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    fail(400, "The request is not valid JSON.");
  }
}
export function createApiHandler(
  repository,
  {
    secureCookies = false,
    allowedOrigins = [],
    rateLimit = true,
    identity,
    services = {},
    hosted = false,
    environment,
    reviewSessions = hosted,
    production = false,
    ownerSubject = "",
    developerStudio = false,
    devStudioAdmin = "",
    devAdminGrant = "",
    studioUploads = false,
    googleContacts = null,
    bulkCart = false,
    sentHistory = !production && ["dev", "test"].includes(environment),
    guestDetails = !production,
    compositionDrafts = !production,
    canvasEditor = production || hosted ? "classic" : "all",
    includeNewCards = false,
    publicSiteUrl = "",
  } = {},
) {
  // Only explicit DEV and TEST Workers get extra capacity for isolated browser sessions.
  const sessionLimits = hosted && !production && (environment === "dev" || environment === "test")
    ? { review: 50, direct: 300, studio: 200 }
    : {};
  const media = services.media ?? new MediaService(repository);
  const studio = services.studio ?? new StudioService(repository, media, { dailySessionLimit: sessionLimits.studio });
  const allowStudioUploads = studioUploads && (!production || !!repository.artworkStore);
  const reviewEnabled = developerStudio && !production && environment === "dev";
  const google=production?null:googleContacts;
  const auth = services.auth ?? new AuthService(repository);
  const billing = services.billing ?? new BillingService(repository);
  const direct = new DirectService(repository, {
    bulk: services.bulk ?? bulkOptions(),
    dailySessionLimit: sessionLimits.direct,
    studio,
    sms: services.smsOptions ?? {
      mode: hosted ? "off" : "outbox",
      publicOrigin: publicSiteUrl,
    },
    emailDelivery: services.directEmailOptions ?? { mode: production ? "off" : "outbox", publicOrigin: publicSiteUrl, testRecipientsOnly: hosted },
    wake: services.smsWake,
  });
  direct.billing = new DirectBillingService(
    repository,
    {
      cardPriceMinor: billing.cardPriceMinor,
      baseCardPriceMinor: billing.baseCardPriceMinor,
      baseCardPriceId: billing.baseCardPriceId,
      cardPromotion: billing.cardPromotion,
      enabled: billing.enabled,
      liveMode: billing.provider.liveMode,
      priceIds: billing.priceIds,
      secretKey: billing.provider.key,
      webhookSecret: billing.provider.webhookSecret,
      returnOrigin: billing.provider.origin,
      fetcher: billing.provider.fetcher,
      amazonPayEnabled: billing.provider.amazonPayEnabled,
    },
    direct,
  );
  // Event and standalone orders share the environment-scoped PayPal merchant,
  // while their repositories and purchase ownership stay separate.
  direct.billing.paypal = billing.paypal;
  if (services.registerDirect) services.registerDirect(direct);

  repository.premiumStatus = (id) => billing.premiumCardStatus(id);
  const app = new ReviewApplication(
    repository,
    identity ?? new LocalTestIdentity(repository),
    {
      dailySessionLimit: sessionLimits.review,
      paidCards: billing.baseCardPriceMinor <= 299,
      includeNewCards,
      replaceCover: (eventId, previous, next, token) =>
        studio.replaceCover(eventId, previous, next, token, allowStudioUploads),
      claimArtwork: (design, context, token) =>
        studio.authorize(design, context, token),
    },
  );
  const cart=new CartService(repository,direct,studio);
  cart.billing=new CartBillingService(repository,direct,cart);
  const composition = new CompositionDrafts(repository);
  const cardDrafts = new CardDraftService(repository, app, (id) =>
    billing.premiumCardStatus(id),
  );
  const vault = new VaultService(repository);
  const invitations = new InvitationService(repository, {
    bulk:direct.bulk,
    emailMode: production ? "off" : "outbox",
    ...services.invitationOptions,
    sms: services.smsOptions ?? {mode: hosted ? "off" : "outbox"},
    wake: services.invitationWake,
  });
  Object.assign(cart,{app,invitations});
  services.registerInvitations?.(async () => {
    if (!services.smsWake) await direct.flushDelivery();
    if(google){
      const due=expireImports(repository);
      if(due)await services.invitationWake?.(Math.max(1,Date.parse(due)-repository.clock().getTime()));
    }
    if(Date.now() >= (cart.nextExpiryCheck || 0)){
      repository.transaction(()=>{cart.expire();repository.run("DELETE FROM detail_submissions WHERE created_at<=?",new Date(repository.clock().getTime()-3600000).toISOString())});
      cart.nextExpiryCheck=Date.now()+3600000;
    }
    await invitations.flush(direct);
  });
  const buckets = new Map();
  function throttle(key, max, period = 60000) {
    if (!rateLimit) return;
    if (services.rateLimit) return services.rateLimit(key, max, period);
    const now = Date.now();
    if (buckets.size > 5000)
      for (const [k, v] of buckets) if (v.until <= now) buckets.delete(k);
    if (buckets.size > 10000) fail(429, "Please try again in a moment.");
    let bucket = buckets.get(key);
    if (!bucket || bucket.until <= now) {
      bucket = { count: 0, until: now + period };
      buckets.set(key, bucket);
    }
    if (++bucket.count > max)
      fail(429, "Please wait a moment before trying again.", "rate_limited");
  }
  return async (request, response) => {
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    if (secureCookies)
      response.setHeader("Strict-Transport-Security", "max-age=31536000");
    response.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'",
    );
    const send = (status, value) => {
      response.statusCode = status;
      response.end(JSON.stringify(value));
    };
    try {
      const path = new URL(request.url, "http://local.invalid").pathname;
      // The seeded DEV operator is never a production identity. Operations in
      // PROD use the owner's MFA-protected Cloudflare account, not that login.
      if (production && path.startsWith("/api/admin/") && !studioPath(path) && !["/api/admin/mfa", "/api/admin/access", "/api/admin/promotions", "/api/admin/diagnostics","/api/admin/sending","/api/admin/bulk-discounts","/api/admin/corporate"].includes(path))
        fail(
          403,
          "Production administration uses the protected operations console.",
        );
      const method = request.method;
      const read = method === "GET";
      if (!path.startsWith("/api/")) fail(404, "Endpoint not found.");
      if (!["GET", "POST", "PATCH", "DELETE"].includes(method) && !(method==="PUT" && path==="/api/direct/cart/sender"))
        fail(405, "This method is not supported.");
      throttle(`all:${request.socket.remoteAddress}`, 600);
      if(path.startsWith("/api/email/") && await emailStatusHttp(repository,direct,request,response,path,send))return;
      if (
        !read &&
        ![
          "/api/billing/stripe/webhook",
          "/api/billing/paypal/webhook",
          "/api/direct/sms/status",
          "/api/direct/sms/inbound",
        ].includes(path) &&
        !/^\/api\/(?:direct|stationery)\/sms\/status\/[a-f0-9-]{36}$/.test(path)
      ) {
        const origin = request.headers.origin;
        const selfOrigin = `${secureCookies ? "https" : "http"}://${request.headers.host}`;
        if (
          !origin ||
          (origin !== selfOrigin && !allowedOrigins.includes(origin)) ||
          request.headers["x-dcb-request"] !== "1"
        )
          fail(
            403,
            "Open this action from TheDigitalCardBox.",
            "origin_rejected",
          );
      }
      const image = bytes => {
        response.statusCode = 200;
        response.setHeader("Content-Type","image/webp");
        response.end(Buffer.from(bytes));
      };
      const download = (name, bytes) => {
        const encoded = encodeURIComponent(name).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
        response.statusCode = 200;
        response.setHeader("Content-Type", "application/octet-stream");
        response.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + encoded);
        response.end(bytes);
      };
      if (read && path.startsWith("/api/templates") && await publicTemplates(repository, path, send, image)) return;
      const jar = cookies(request);
      const historyPath = sentHistory && path.match(/^\/api\/direct\/history(?:\/([a-f0-9-]{36})(\/art)?)?$/);
      const accountSend = sentHistory && method === "POST" && /^\/api\/direct\/cards\/[a-f0-9-]{36}\/send$/.test(path)
        && request.headers["x-dcb-account-csrf"];
      const resolvedSession =
        path === "/api/session" && method === "DELETE"
          ? app.session(jar[HOST_COOKIE])
          : path.startsWith("/api/direct/") && !historyPath && !accountSend && !/^\/api\/direct\/(?:orders\/[^/]+\/checkout|cards\/[^/]+\/quote|cart\/(?:quote|checkout|invitations|send-free|lines\/[^/]+\/recipients))$/.test(path)
            ? null
            : await auth.resolve(app, jar[HOST_COOKIE]);
      // A deployment-specific test grant must never follow a shared Auth account to UAT or a preview.
      const studioGrant = hosted && environment === "dev" && !production && developerStudio &&
        auth.origin && auth.origin === (secureCookies ? "https://" : "http://") + request.headers.host
        ? devStudioAdmin : "";
      const isPurchase = method === "POST" && /\/(?:quotes|quote|checkout)$/.test(path);
      const session = isPurchase || path === "/api/session" || path === "/api/host/profile" || path.startsWith("/api/admin/")
        ? adminSession(repository, resolvedSession, auth.provider.origin, ownerSubject, developerStudio && !production, studioGrant, reviewEnabled, devAdminGrant)
        : resolvedSession;
      if (isPurchase && session?.adminMfa) {
        const bridge = repository.one("SELECT * FROM auth_sessions WHERE token_hash=?", session.token_hash);
        const user = await auth.provider.verifiedUser(JSON.parse(repository.decrypt(bridge.tokens_ciphertext)).access_token);
        session.adminMfa = user.id === bridge.subject && !!user.factors?.some(f => f.factor_type === "totp" && f.status === "verified");
      }
      const accountAccess = () => session.adminRole
        ? { adminRole: session.adminRole, access: session.access }
        : { adminRole: null };
      const requireCsrf = () => {
        app.requireHost(session);
        if (
          !request.headers["x-csrf-token"] ||
          request.headers["x-csrf-token"] !== session.csrf_token
        )
          fail(403, "Refresh this page before saving.", "csrf_failed");
      };
      if (guestDetails && path.includes("/details") && await detailsHttp({
        repo: repository, app, direct, session, requireCsrf, method, request, response, path,
        readBody: body, send, testing: hosted && !production,
        sms: invitations.guestSmsReady(), testOutbox: invitations.sms.mode === "outbox",
      })) return;
      if(path.startsWith("/api/contacts/google/"))return await googleHttp({repo:repository,config:google,request,session,method,path,send,readBody:body,requireCsrf,throttle,wake:services.invitationWake});
      if(path.startsWith("/api/contacts")&&await contactsHttp({repo:repository,direct,session,requireCsrf,method,path,request,readBody:body,send}))return;
      if (await adminHttp({ wake:services.smsWake,
        repo: repository, auth, app, billing, session, method, path,
        readBody: () => body(request, studioPath(path) ? maxStudioUploadRequest : undefined),
        requireCsrf, throttle, ownerSubject, send, image, download, production, studioGrant, reviewEnabled, devAdminGrant, developerStudio: developerStudio && !production,
      })) return;
      const origin = `${secureCookies ? "https" : "http"}://${request.headers.host}`;
      const uatFixtures = !production && environment === "test" && billing.configuration().testMode && billing.payToKeep;
      const configuration = async () => ({
        ...(uatFixtures ? { uatFixtures: true } : {}),
        auth: await auth.provider.settings(),
        connected: true,
        hosted,
        publicSiteUrl: publicSiteUrl || origin,
        reviewSessions,
        studioUploads: allowStudioUploads,
        ...(sentHistory ? { sentHistory: true } : {}),
        bulkCart,
        googleContacts:!!google,
        guestDetails,
        compositionDrafts,
        canvasEditor: ["personal", "cards", "all"].includes(canvasEditor) ? canvasEditor : "classic",
        gifCount: media.gifs().length,
        ai: {
          available: media.available && repository.flags().assistance,
          dailyLimit: 20,
          perGuest: 2,
        },
        feedback: true,
        billing: billing.configuration(),
        bulkDiscount: liveDiscount(repository,billing.cardPriceMinor),
      });
      if (
        await authHttp({
          auth,
          app,
          session,
          jar,
          path,
          method,
          request,
          response,
          readBody: body,
          throttle,
          cookie,
          secureCookies,
        })
      )
        return;
      if (historyPath) {
        const host = app.requireHost(session);
        if (!host.registered) fail(403, "Sign in with a verified account to see sent cards.");
        const [, id, art] = historyPath;
        if (read && id) {
          if (!art) return send(200, direct.historyCard(host.id, id));
          const source = direct.historyArt(host.id, id);
          response.setHeader("Content-Type", source.mime);
          response.end(await repository.readArtwork(source.image));
          return;
        }
        if (read) {
          const before = new URL(request.url, "http://local.invalid").searchParams.get("before");
          return send(200, direct.history(host.id, before));
        }
        if (method !== "POST" || id) fail(405, "Unsupported history action.");
        requireCsrf();
        throttle("history:" + host.id, 60);
        const input = await body(request);
        return send(200, direct.linkHistory(host, jar.dcb_direct, input));
      }
      if (accountSend && (!session?.host.registered || accountSend !== session.csrf_token))
        fail(403, "Your account changed. Refresh before sending.", "csrf_failed");
      if (
        await directHttp({
          senderAccountId: accountSend ? session.host.id : null,
          direct,cart,bulkCart,
          app,
          hostSession: session,
          jar,
          path,
          method,
          request,
          response,
          readBody: body,
          cookie,
          secureCookies,
          send,
        })
      )
        return;
      if (/^\/api\/stationery\/sms\/status\/[a-f0-9-]{36}$/.test(path)) {
        if (method !== "POST") fail(405, "Use POST for delivery status.");
        return send(200,invitations.smsStatus(path, await providerForm(request), request.headers["x-twilio-signature"]));
      }
      const compositionPath = path.match(/^\/api\/host\/composition-drafts(?:\/([a-f0-9-]{36}))?$/);
      if (compositionPath && compositionDrafts) {
        const host = app.requireHost(session);
        if (production && !host.registered) fail(403, "Sign in with a verified account to save drafts.");
        const id = compositionPath[1];
        if (read && !id) return send(200, { drafts: composition.list(host.id), csrfToken: session.csrf_token });
        requireCsrf();
        if (method === "POST" && id) {
          throttle("composition:" + host.id, 90);
          return send(200, { draft: composition.save(host.id, id, await body(request)) });
        }
        if (method === "DELETE" && id) {
          const revision = request.headers["if-match"];
          return send(200, composition.remove(host.id, id, revision === undefined ? undefined : Number(revision)));
        }
        fail(405, "Choose a draft to update.");
      }
      const stationery = path.match(/^\/api\/host\/events\/([a-zA-Z0-9-]+)\/stationery(?:\/(select|check|send))?$/);
      if (stationery) {
        const [, eventId, operation] = stationery;
        if (read && !operation) return send(200, invitations.list(app, session, eventId));
        if (method !== "POST") fail(405, "Use POST to update stationery.");
        requireCsrf();
        const input = await body(request, ["send","check"].includes(operation) ? 262144 : 32768);
        if (operation === "select") return send(200, invitations.select(app, session, eventId, input, jar.dcb_studio));
        if(operation==="check"){
          throttle("stationery-check:"+session.host.id,30);
          return send(200,invitations.queue(app,session,eventId,input,publicSiteUrl||origin,direct,true));
        }
        if (operation === "send") {
          throttle("stationery:" + session.host.id, 10);
          const result = invitations.queue(app, session, eventId, input, publicSiteUrl || origin,direct);
          if (services.invitationWake) await invitations.wake(1000);
          else await invitations.flush(direct);
          return send(result.repeated ? 200 : 202, result);
        }
        return send(200, invitations.save(app, session, eventId, input, jar.dcb_studio));
      }
      const purchase = await billingHttp({
        billing,
        directBilling: direct.billing,cartBilling:cart.billing,
        app,
        session,
        jar,
        path,
        method,
        request,
        readBody: body,
        throttle,
      });
      if (purchase) return send(purchase.status || 200, purchase.value);
      const sendImage = async (image) => {
        const bytes = await repository.readArtwork(image.image);
        response.statusCode = 200;
        response.setHeader("Content-Type", image.mime);
        response.setHeader(
          "Content-Disposition",
          "inline; filename=card-art.webp",
        );
        response.end(bytes);
      };
      const delivered = path.match(/^\/api\/invitations\/([a-zA-Z0-9_-]{20,100})\/stationery\/([a-f0-9-]{36})(\/artwork)?$/);
      if (delivered && read) {
        const result = invitations.delivered(delivered[1], delivered[2]);
        if(delivered[3]) return await sendImage(studio.stationeryArtwork(result.eventId,result.design.artId));
        return send(200,{design:result.design,title:result.title});
      }

      if (path === "/api/studio/session" && read) {
        throttle(`studio:${request.socket.remoteAddress}`, 20);
        const value = studio.session(
          jar.dcb_studio,
          request.socket.remoteAddress,
        );
        if (value.cookieToken)
          response.setHeader(
            "Set-Cookie",
            cookie(
              "dcb_studio",
              value.cookieToken,
              "/api",
              secureCookies,
              604800,
            ),
          );
        return send(200, { csrfToken: value.csrfToken });
      }
      if (path === "/api/studio/photos" && method === "POST") {
        if (!allowStudioUploads) fail(404, "Photo uploads are unavailable.");
        const value = await studio.upload(
          jar.dcb_studio,
          request.headers["x-csrf-token"] || "",
          await body(request, maxStudioUploadRequest),
          request.socket.remoteAddress,
        );
        return send(value.repeated ? 200 : 201, value);
      }
      if (path === "/api/studio/art" && method === "POST") {
        const value = await studio.generate(
          jar.dcb_studio,
          request.headers["x-csrf-token"],
          await body(request),
          request.socket.remoteAddress,
        );
        return send(value.repeated ? 200 : 201, value);
      }
      const studioImage = path.match(/^\/api\/studio\/art\/([a-f0-9-]{36})$/);
      if (studioImage && read)
        return await sendImage(studio.image(jar.dcb_studio, studioImage[1]));
      const hostStudioImage = path.match(
        /^\/api\/host\/studio-art\/([a-f0-9-]{36})$/,
      );
      if (hostStudioImage && read)
        return await sendImage(studio.hostImage(app, session, hostStudioImage[1]));
      const guestStudioImage = path.match(
        /^\/api\/invitations\/([A-Za-z0-9_-]{20,100})\/studio-art\/([a-f0-9-]{36})$/,
      );
      if (guestStudioImage && read)
        return await sendImage(
          studio.guestImage(
            app,
            guestStudioImage[1],
            jar.dcb_guest,
            guestStudioImage[2],
          ),
        );
      if (path === "/api/config" && read)
        return send(200, await configuration());
      if (path === "/api/gifs" && read) {
        const query = new URL(request.url, "http://local.invalid").searchParams;
        if ([...query.keys()].some((k) => k !== "q"))
          fail(422, "Use the animation search field.");
        return send(200, {
          gifs: media.gifs(query.get("q") || ""),
          source: "TheDigitalCardBox animation collection",
        });
      }
      if (path === "/api/review/session" && method === "POST") {
        if (!reviewSessions) fail(404, "Endpoint not found.");
        keys(await body(request), []);
        const result = session
          ? { account: publicHost(session.host), csrfToken: session.csrf_token }
          : app.startReview(request.socket.remoteAddress);
        if (result.token)
          response.setHeader(
            "Set-Cookie",
            cookie(HOST_COOKIE, result.token, "/api", secureCookies, 604800),
          );
        return send(200, {
          account: result.account,
          csrfToken: result.csrfToken,
          configuration: await configuration(),
        });
      }
      if (path === "/api/feedback/session" && read) {
        throttle(`feedback-session:${request.socket.remoteAddress}`, 20);
        const result = media.feedbackSession(jar.dcb_feedback);
        if (result.cookieToken)
          response.setHeader(
            "Set-Cookie",
            cookie(
              "dcb_feedback",
              result.cookieToken,
              "/api/feedback",
              secureCookies,
              86400,
            ),
          );
        return send(200, { csrfToken: result.csrfToken });
      }
      if (path === "/api/feedback" && method === "POST") {
        const result = media.saveFeedback(
          jar.dcb_feedback,
          request.headers["x-csrf-token"],
          await body(request),
          request.socket.remoteAddress,
        );
        return send(result.repeated ? 200 : 201, { id: result.id });
      }
      if (path === "/api/admin/feedback" && read)
        return send(200, { feedback: media.listFeedback(app, session) });
      let featureMatch = path.match(
        /^\/api\/admin\/feedback\/([A-Za-z0-9-]+)$/,
      );
      if (featureMatch && method === "PATCH") {
        requireCsrf();
        return send(
          200,
          media.reviewFeedback(
            app,
            session,
            featureMatch[1],
            await body(request),
          ),
        );
      }
      if (path === "/api/admin/media" && read) {
        app.requireOperator(session);
        return send(200, { ai: media.status() });
      }
      if (path === "/api/admin/media" && method === "PATCH") {
        requireCsrf();
        app.requireOperator(session);
        const input = await body(request);
        keys(input, ["enabled"]);
        if (typeof input.enabled !== "boolean")
          fail(422, "Choose a card artwork setting.");
        if (input.enabled && !media.status().configured)
          fail(
            409,
            "Configure the server-side AI key before enabling card artwork.",
          );
        repository.transaction(() => {
          repository.run(
            "UPDATE runtime_settings SET value=? WHERE key='ai_cards_enabled'",
            input.enabled ? "1" : "0",
          );
          repository.audit(
            session.host.id,
            "AI card artwork " + (input.enabled ? "enabled" : "paused") + ".",
          );
        });
        return send(200, { ai: media.status() });
      }
      featureMatch = path.match(
        /^\/api\/invitations\/([A-Za-z0-9_-]{20,100})\/art(?:\/([A-Za-z0-9-]+))?$/,
      );
      if (featureMatch) {
        if (method === "POST" && !featureMatch[2]) {
          const result = await media.generate(
            app,
            featureMatch[1],
            jar.dcb_guest,
            request.headers["x-csrf-token"],
            await body(request),
            request.socket.remoteAddress,
          );
          return send(result.repeated ? 200 : 201, result);
        }
        if (read && featureMatch[2])
          return await sendImage(
            media.guestArt(
              app,
              featureMatch[1],
              jar.dcb_guest,
              featureMatch[2],
            ),
          );
      }
      featureMatch = path.match(/^\/api\/host\/art\/([A-Za-z0-9-]+)$/);
      if (featureMatch && read)
        return await sendImage(media.hostArt(app, session, featureMatch[1]));
      if (path === "/api/health" && read)
        return send(200, {
          ok: true,
          mode: production
            ? "production"
            : hosted
              ? "hosted-review"
              : "local-test",
          moneyMovement: false,
          productPayments: billing.available
            ? billing.provider.liveMode
              ? "stripe-live"
              : "stripe-test-only"
            : "disabled",
        });
      if (path === "/api/session" && read)
        return send(200, {
          // Before TEST has an owner, a verified user can privately check their
          // own issuer UID. Only the deployer can install the owner binding.
          ...(!production && environment === "test" && !ownerSubject && session?.managedAccountId
            ? { testAuthUid: repository.one("SELECT subject FROM auth_sessions WHERE token_hash=? AND issuer=? AND recovery=0",session.token_hash,auth.provider.origin)?.subject }
            : {}),
          account: session ? { ...publicHost(session.host), ...accountAccess() } : null,
          csrfToken: session?.csrf_token ?? null,
          flags: repository.flags(),
          configuration: await configuration(),
        });
      if (path === "/api/session" && method === "POST") {
        throttle(`login:${request.socket.remoteAddress}`, 12, 15 * 60000);
        const result = app.login(await body(request));
        if (jar[HOST_COOKIE]) await auth.logout(jar[HOST_COOKIE]);
        response.setHeader(
          "Set-Cookie",
          cookie(HOST_COOKIE, result.token, "/api", secureCookies),
        );
        return send(200, {
          account: result.account,
          csrfToken: result.csrfToken,
        });
      }
      if (path === "/api/session" && method === "DELETE") {
        requireCsrf();
        await auth.logout(jar[HOST_COOKIE]);
        response.setHeader(
          "Set-Cookie",
          cookie(HOST_COOKIE, "", "/api", secureCookies, 0),
        );
        return send(200, { ok: true });
      }
      if (path === "/api/host/workspace" && read) {
        const query = new URL(request.url, "http://local.invalid").searchParams;
        if (
          [...query.keys()].some(
            (key) => !["events", "entries", "gifts"].includes(key),
          ) ||
          [...query.keys()].some((key) => query.getAll(key).length !== 1)
        )
          fail(422, "Choose a valid workspace page.");
        return send(
          200,
          repository.workspace(
            app.requireHost(session),
            Object.fromEntries(query),
          ),
        );
      }
      if (path === "/api/host/profile" && method === "PATCH") {
        requireCsrf();
        return send(200, {
          account: { ...app.saveProfile(session, await body(request)), ...accountAccess() },
        });
      }
      if (path === "/api/host/events" && method === "POST") {
        requireCsrf();
        throttle(`create:${session.host.id}`, 20);
        return send(201, {
          event: app.createEvent(session, await body(request), jar.dcb_studio),
        });
      }
      // Reproduce the closed-event fixture used in billing tests. Leave the
      // app clock, order eligibility and every payment/export check intact.
      const fixture = path.match(/^\/api\/host\/events\/([^/]+)\/close-test-box$/);
      if (fixture && method === "POST" && uatFixtures) {
        requireCsrf();
        const input = await body(request);
        keys(input, ["revision", "confirm"]);
        const result = repository.transaction(() => {
          const event = app.ownedEvent(session, fixture[1]);
          app.requireRecentAuthentication(session);
          app.revision(event, input.revision);
          if (!event.title.startsWith("UAT ") || input.confirm !== event.title ||
              event.status !== "published" || windowFor(event, repository.clock()) !== "open" ||
              !repository.exportableCardCount(event.id))
            fail(409, "Use an open UAT test box with an eligible card and confirm its title.");
          const date = shiftDays(dayInZone(repository.clock(), event.timezone), event.type === "Wedding" ? -367 : -91);
          repository.run("UPDATE events SET date=?,revision=revision+1 WHERE id=? AND owner_id=?",date,event.id,session.host.id);
          repository.audit(session.host.id, "UAT test box closed for keepsake checkout. Previous date " + event.date, event.id);
          return { date };
        });
        return send(200,result);
      }
      let match = path.match(/^\/api\/host\/events\/([^/]+)\/export$/);
      if (match && method === "POST") {
        requireCsrf();
        throttle(`export:${session.host.id}`, 120);
        return send(
          200,
          vault.exportPage(app, session, match[1], await body(request), billing),
        );
      }
      match = path.match(/^\/api\/host\/events\/([^/]+)\/destinations$/);
      if (match && method === "PATCH") {
        requireCsrf();
        return send(200, {
          event: app.saveDestination(
            session,
            match[1],
            await body(request),
            request.headers["if-match"],
          ),
        });
      }
      match = path.match(/^\/api\/host\/gift-intents\/([^/]+)$/);
      if (match && method === "PATCH") {
        requireCsrf();
        return send(
          200,
          app.confirmGift(session, match[1], await body(request)),
        );
      }
      match = path.match(
        /^\/api\/host\/events\/([^/]+)(?:\/(rotate-link|book))?$/,
      );
      if (match) {
        const [, id, operation] = match;
        if (read && !operation)
          return send(200, {
            event: repository.event(app.ownedEvent(session, id)),
          });
        if (read && operation === "book")
          return send(200, app.book(session, id));
        if (method === "PATCH" && !operation) {
          requireCsrf();
          return send(200, {
            event: app.updateEvent(
              session,
              id,
              await body(request),
              request.headers["if-match"],
              jar.dcb_studio,
            ),
          });
        }
        if (method === "POST" && operation === "rotate-link") {
          requireCsrf();
          keys(await body(request), []);
          return send(200, {
            event: app.rotateLink(session, id, request.headers["if-match"]),
          });
        }
      }
      match = path.match(/^\/api\/host\/events\/([^/]+)\/cards$/);
      if (match && method === "PATCH") {
        requireCsrf();
        const input = await body(request);
        keys(input, ["ids", "action"]);
        return send(200, app.moderateCards(session, match[1], input.ids, input.action));
      }
      match = path.match(/^\/api\/host\/cards\/([^/]+)$/);
      if (match && (method === "PATCH" || method === "DELETE")) {
        requireCsrf();
        const input = await body(request);
        keys(input, method === "PATCH" ? ["action"] : []);
        return send(
          200,
          app.moderateCard(
            session,
            match[1],
            method === "DELETE" ? "remove" : input.action,
          ),
        );
      }
      const draftMatch = path.match(
        /^\/api\/invitations\/([A-Za-z0-9_-]{20,100})\/card-drafts(?:\/([a-f0-9-]{36})\/send)?$/,
      );
      if (draftMatch && method === "POST") {
        throttle(
          "card-draft:" +
            hash(draftMatch[1]) +
            ":" +
            request.socket.remoteAddress,
          30,
        );
        const input = await body(request);
        const result = draftMatch[2]
          ? cardDrafts.send(
              draftMatch[1],
              jar.dcb_guest,
              request.headers["x-csrf-token"],
              draftMatch[2],
              input,
            )
          : cardDrafts.save(
              draftMatch[1],
              jar.dcb_guest,
              request.headers["x-csrf-token"],
              input,
              jar.dcb_studio,
            );
        return send(result.repeated ? 200 : 201, result);
      }
      match = path.match(
        /^\/api\/invitations\/([A-Za-z0-9_-]{20,100})(?:\/(cards|gift-intents))?$/,
      );
      if (match) {
        const [, token, operation] = match;
        if (read && !operation) {
          const result = app.invitation(token, jar.dcb_guest);
          if (result.cookieToken)
            response.setHeader(
              "Set-Cookie",
              cookie(
                "dcb_guest",
                result.cookieToken,
                `/api/invitations/${token}`,
                secureCookies,
                86400,
              ),
            );
          const { cookieToken: _, ...value } = result;
          return send(200, value);
        }
        if (method === "POST" && operation === "gift-intents") {
          throttle(
            `gift:${hash(token)}:${request.socket.remoteAddress}`,
            30,
            60000,
          );
          const result = app.prepareGift(
            token,
            jar.dcb_guest,
            request.headers["x-csrf-token"],
            await body(request),
          );
          return send(result.repeated ? 200 : 201, result);
        }
        if (method === "POST" && operation === "cards") {
          throttle(
            `submit:${hash(token)}:${request.socket.remoteAddress}`,
            30,
            60000,
          );
          const result = app.submitCard(
            token,
            jar.dcb_guest,
            request.headers["x-csrf-token"],
            await body(request),
            jar.dcb_studio,
          );
          return send(result.repeated ? 200 : 201, result);
        }
      }
      if (path === "/api/admin/summary" && read) {
        app.requireOperator(session);
        return send(200, repository.adminSummary());
      }
      match = path.match(/^\/api\/admin\/flags\/([a-zA-Z]+)$/);
      if (match && method === "PATCH") {
        requireCsrf();
        return send(200, {
          flags: app.setFlag(session, match[1], await body(request)),
        });
      }
      fail(404, "Endpoint not found.");
    } catch (error) {
      const limit = hosted && !production && environment === "dev" && devStorageLimit(error);
      if (limit) return send(503, { error: limit });
      if (error instanceof Problem) {
        if (error.status === 429) response.setHeader("Retry-After", "60");
        send(error.status, {
          error: { code: error.code, message: error.message },
        });
      } else {
        console.error("API operation failed:", error.name);
        send(500, {
          error: {
            code: "server_error",
            message: "This action could not be completed. Please try again.",
          },
        });
      }
    }
  };
}
export function createApiServer(repository, options = {}) {
  const server = createServer(createApiHandler(repository, options));
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return server;
}
