import {manageCorporate} from "./corporate.mjs";
import { hasAdminAccess } from "./domain/admin.mjs";
import {discountHistory,changeDiscount} from "./bulk-discounts.mjs";
import { hash } from "./domain/identity.mjs";
import { artistAccess, studioPath, designerHttp } from "./designer-studio.mjs";
import { collectionKeys } from "../src/modules/design/artist.ts";
import { inspectStripeSetup } from "./billing-setup.mjs";
import { supportedEvents } from "./billing-service.mjs";
import { fail, keys } from "./domain/events.mjs";
import { createPromotion, listPromotions, promotionCode } from "./promotions.mjs";


const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const accountId = /^(?:visitor-)?[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function claims(access) {
  try { return JSON.parse(Buffer.from(access.split(".")[1], "base64url")); }
  catch { return {}; }
}

// The server generates the account ID and binds it to exactly one managed subject.
// The deployer supplies only a fingerprint and a fixed issue time. Never match an email.
export function studioAdminExpiry(binding, issuer, hostId, now) {
  if (!binding || typeof binding !== "string" || !accountId.test(hostId)) return null;
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(binding);
  if (!match || hash(issuer + "/" + hostId) !== match[2]) return null;
  const issued = Number(match[1]);
  const end = issued + 30 * 86400000;
  return now >= issued && now < end ? new Date(end).toISOString() : null;
}

// Both the session bridge and subject binding are written only after managed Auth verification.
export function adminSession(repo, session, issuer, ownerSubject, developerStudio = false, studioGrant = "", reviewEnabled = false, devAdminGrant = "") {
  if (!session) return null;
  session = { ...session, artistScopes: [], managedAccountId: null, adminRole: null, adminMfa: false };
  if (!issuer) return session;
  const bridge = repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", session.token_hash);
  if (!bridge || bridge.recovery || bridge.issuer !== issuer) return session;
  const link = repo.one("SELECT host_id FROM auth_subjects WHERE issuer=? AND subject=?", issuer, bridge.subject);
  if (link?.host_id !== session.host.id) return session;
  const grant = repo.one("SELECT * FROM admin_access_grants WHERE host_id=? AND issuer=? AND subject=?", link.host_id, issuer, bridge.subject);
  const owner = uuid.test(ownerSubject || "") && bridge.subject === ownerSubject;
  const developer = grant && !grant.revoked_at && Date.parse(grant.expires_at) > repo.clock().getTime();
  const { expiresAt: artistExpiresAt, ...removal } = artistAccess(repo, link.host_id, issuer, bridge.subject);
  const { scopes } = removal;
  const studioExpiresAt = developerStudio && !owner
    ? studioAdminExpiry(studioGrant, issuer, link.host_id, repo.clock().getTime()) : null;
  // A second private setting pins both the account and the existing grant's
  // expiry. It is inert without the independently verified stable DEV grant.
  const delegated = !!studioExpiresAt && reviewEnabled &&
    devAdminGrant === Math.floor(Date.parse(studioExpiresAt) / 1000) + ":" + link.host_id;
  const role = owner ? "owner" : delegated ? "dev-admin" : studioExpiresAt ? "studio-admin" : developer ? "developer" : scopes.length ? "designer" : null;
  // Profile display only. Keep independent grants separate even when one role takes precedence.
  const access = [];
  if (owner) access.push({ role: "owner", devGallery: developerStudio });
  else {
    if (studioExpiresAt) access.push({ role: delegated ? "dev-admin" : "studio-admin", expiresAt: studioExpiresAt });
    if (developer) access.push({ role: "developer", studio: developerStudio, expiresAt: grant.expires_at });
    if (scopes.length) access.push({
      role: "designer", expiresAt: artistExpiresAt, scopes,
      canHide: removal.canHide, canDelete: removal.canDelete,
      ...(reviewEnabled && removal.canReview ? { canReview: true } : {}),
    });
  }
  const tokens = JSON.parse(repo.decrypt(bridge.tokens_ciphertext));
  const jwt = claims(tokens.access_token);
  return { ...session, removal, studioExpiresAt, access,
    artistScopes: (studioExpiresAt || (developer && developerStudio)) ? collectionKeys : scopes,
    reviewEnabled, reviewScopes: reviewEnabled && removal.canReview ? scopes : [],
    assignedScopes: scopes, managedAccountId: link.host_id, adminRole: role,
    adminMfa: !!role && jwt.sub === bridge.subject && jwt.iss === issuer + "/auth/v1" &&
      jwt.aal === "aal2" && jwt.exp * 1000 > repo.clock().getTime() };
}

export async function adminHttp({ wake, repo, auth, app, billing, session, method, path, readBody, requireCsrf, throttle, ownerSubject, send, image, download, production, developerStudio, studioGrant, reviewEnabled, devAdminGrant }) {
  if (!studioPath(path) && !["/api/admin/access", "/api/admin/mfa", "/api/admin/promotions", "/api/admin/diagnostics","/api/admin/sending","/api/admin/bulk-discounts","/api/admin/corporate"].includes(path)) return false;
  app.requireHost(session);
  if (!session.adminRole) fail(403, "Your account has no administration access.");
  if (method !== "GET") requireCsrf();
  if (path === "/api/admin/mfa") {
    throttle("admin-mfa:" + session.host.id, 12);
    const bridge = repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", session.token_hash);
    const previous = JSON.parse(repo.decrypt(bridge.tokens_ciphertext));
    const access = previous.access_token;
    const user = await auth.provider.verifiedUser(access);
    if (user.id !== bridge.subject) fail(403, "Your verified account changed.");
    const factors = (user.factors || []).filter(f => f.factor_type === "totp" && uuid.test(f.id));
    if (method === "GET") {
      send(200, { role: session.adminRole, studioExpiresAt: session.studioExpiresAt, designer: session.artistScopes.length > 0, verified: session.adminMfa && factors.some(f => f.status === "verified"),
        factors: factors.filter(f => f.status === "verified").map(f => ({ id: f.id, name: f.friendly_name || "Authenticator" })) });
      return true;
    }
    if (method !== "POST") fail(405, "Use GET or POST.");
    const input = await readBody();
    keys(input, ["action", "factorId", "code"]);
    if (input.action === "enroll") {
      app.requireRecentAuthentication(session);
      if (factors.some(f => f.status === "verified")) fail(409, "Verify your existing authenticator.");
      for (const factor of factors.filter(f => f.status === "unverified"))
        await auth.provider.call("factors/" + factor.id, undefined, access, "DELETE");
      const enrolled = await auth.provider.call("factors", { factor_type: "totp", friendly_name: "DigitalCardBox administration", issuer: "DigitalCardBox" }, access);
      if (!uuid.test(enrolled.id) || !/^[A-Z2-7=]{16,128}$/i.test(enrolled.totp?.secret || "")) fail(502, "Authenticator enrollment failed.");
      send(200, { factorId: enrolled.id, secret: enrolled.totp.secret });
      return true;
    }
    if (input.action !== "verify" || !factors.some(f => f.id === input.factorId) || !/^\d{6}$/.test(input.code || ""))
      fail(422, "Enter a six-digit authenticator code.");
    const endpoint = "factors/" + input.factorId;
    const challenge = await auth.provider.call(endpoint + "/challenge", {}, access);
    if (!uuid.test(challenge.id)) fail(502, "Authenticator challenge failed.");
    const tokens = auth.validateTokens(await auth.provider.call(endpoint + "/verify", { challenge_id: challenge.id, code: input.code }, access));
    const verified = await auth.provider.verifiedUser(tokens.access_token);
    const jwt = claims(tokens.access_token);
    if (verified.id !== bridge.subject || jwt.sub !== bridge.subject || jwt.iss !== bridge.issuer + "/auth/v1" || jwt.aal !== "aal2")
      fail(403, "Authenticator verification failed.");
    repo.transaction(() => {
      const current = repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", session.token_hash);
      if (current?.tokens_ciphertext !== bridge.tokens_ciphertext) fail(409, "Sign in again before verification.");
      repo.run("UPDATE auth_sessions SET tokens_ciphertext=?,access_expires_at=?,checked_at=? WHERE token_hash=?",
        repo.encrypt(JSON.stringify({...tokens, authentication_method: previous.authentication_method})),
        new Date(repo.clock().getTime() + tokens.expires_in * 1000).toISOString(), repo.now(), session.token_hash);
      repo.audit(session.host.id, "Administrator authenticator verified.");
    });
    send(200, { verified: true });
    return true;
  }
  if (!session.adminMfa) fail(403, "Verify your authenticator to continue.");
  // Provider validation also catches revoked factors before privileged operations.
  const bridge = repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", session.token_hash);
  const user = await auth.provider.verifiedUser(JSON.parse(repo.decrypt(bridge.tokens_ciphertext)).access_token);
  if (user.id !== bridge.subject || !user.factors?.some(f => f.factor_type === "totp" && f.status === "verified"))
    fail(403, "Verify an active authenticator to continue.");
  const refreshDesigner = () => adminSession(repo, session, auth.provider.origin, ownerSubject,
    developerStudio, studioGrant, reviewEnabled, devAdminGrant);
  if (studioPath(path)) {
    return designerHttp({repo,session,method,path,readBody,send,throttle,image,download,refreshDesigner,issuer:bridge.issuer,ownerSubject,production,developerStudio});
  }
  if (!["owner", "dev-admin", "developer"].includes(session.adminRole)) fail(403,"This action is outside Designer Studio.");
  if (path === "/api/admin/diagnostics") {
    if (method !== "GET") fail(405, "Use GET for diagnostics.");
    throttle("admin-diagnostics:" + session.host.id, 3);
    const check = await inspectStripeSetup(billing, [...supportedEvents]);
    send(200, { testMode: check.testMode, checkoutEnabled: check.checkoutEnabled, pricingVerified: check.pricingVerified,
      webhookSettingsVerified: check.webhook.settingsVerified, webhookDeliveryVerified: check.webhookDeliveryVerified });
    return true;
  }
  if (!hasAdminAccess(session)) fail(403, "Administrator access required.");
  // Recheck the verified account, grant and expiry inside the operation, with no external IO in the transaction.
  const assertAdmin = () => {
    const current = refreshDesigner();
    if (!hasAdminAccess(current) || !current.adminMfa) fail(403, "Administrator access changed.");
  };
  if(path==="/api/admin/corporate"){
    const input=method==="GET"?null:await readBody();
    const value=repo.transaction(()=>{
      assertAdmin();
      return manageCorporate(repo,session.host.id,method,input);
    });
    send(200,value);
    return true;
  }
  if(path==="/api/admin/bulk-discounts"){
    const input=method==="GET"?null:await readBody();
    const value=repo.transaction(()=>{
      assertAdmin();
      const base=billing.configuration().prices["premium-card"];
      if(method!=="GET")changeDiscount(repo,session.host.id,base,input,method);
      return discountHistory(repo,base);
    });
    send(200,value);
    return true;
  }
  if(path==="/api/admin/sending"){
    if(method==="PATCH"){
      const input=await readBody();
      keys(input,["id"]);
      repo.transaction(()=>{
        assertAdmin();
        if(typeof input.id!=="string"||!repo.run("UPDATE sending_pauses SET cleared_at=?,cleared_by=? WHERE id=? AND cleared_at IS NULL",repo.now(),session.host.id,input.id).changes)fail(404,"Pause not found.");
        for(const table of ["invitation_messages","direct_email_outbox"]) repo.run("UPDATE "+table+" SET error_code=NULL,not_before=NULL WHERE state='pending' AND error_code='list_review'");
        repo.audit(session.host.id,"Email pause cleared.");
      });
      await wake?.();
    }else if(method!=="GET")fail(405,"Use GET or PATCH.");
    send(200,{pauses:repo.all("SELECT id,reason,scope,created_at FROM sending_pauses WHERE cleared_at IS NULL ORDER BY created_at DESC LIMIT 100")});
    return true;
  }
  if (path === "/api/admin/promotions") {
    if (method === "POST") {
      const input = await readBody();
      repo.transaction(() => { assertAdmin(); createPromotion(repo, session.host.id, input); });
    } else if (method === "PATCH") {
      const input = await readBody();
      keys(input, ["code", "enabled"]);
      if (typeof input.enabled !== "boolean") fail(422, "Choose whether to enable the promotion.");
      const code = promotionCode(input.code);
      repo.transaction(() => {
        assertAdmin();
        if (!repo.one("SELECT code FROM billing_promotions WHERE code=?", code)) fail(404, "Promotion not found.");
        repo.run("UPDATE billing_promotions SET enabled=? WHERE code=?", Number(input.enabled), code);
        repo.audit(session.host.id, "Promotion status changed: " + code);
      });
    } else if (method !== "GET") fail(405, "Use GET, POST or PATCH.");
    assertAdmin();
    send(200, { promotions: listPromotions(repo) });
    return true;
  }
  if (method === "POST") {
    const input = await readBody();
    keys(input, ["accountId", "expectedEmail", "expiresAt", "action"]);
    if (!accountId.test(input.accountId || "") || !["grant", "revoke"].includes(input.action)) fail(422, "Choose a verified developer account.");
    repo.transaction(() => {
      assertAdmin();
      const link = repo.one("SELECT a.*,h.email FROM auth_subjects a JOIN hosts h ON h.id=a.host_id WHERE a.host_id=? AND a.issuer=?", input.accountId, bridge.issuer);
      if (!link || link.subject === ownerSubject || link.host_id === session.host.id) fail(422, "Choose a different verified account.");
      if (input.action === "revoke") {
        repo.run("UPDATE admin_access_grants SET revoked_at=? WHERE host_id=?", repo.now(), input.accountId);
      } else {
        if (typeof input.expectedEmail !== "string" || link.email.toLowerCase() !== input.expectedEmail.trim().toLowerCase())
          fail(422, "The account ID and verified developer email must match.");
        const expires = Date.parse(input.expiresAt);
        if (session.adminRole === "dev-admin" && expires > Date.parse(session.studioExpiresAt))
          fail(422, "Access must end by your DEV administrator expiry.");
        if (!Number.isFinite(expires) || expires <= repo.clock().getTime() || expires > repo.clock().getTime() + 366 * 86400000)
          fail(422, "Choose an access expiration within one year.");
        repo.run("DELETE FROM admin_access_grants WHERE host_id=?", input.accountId);
        repo.run("INSERT INTO admin_access_grants VALUES(?,?,?,?,?,?,NULL)", input.accountId, link.issuer, link.subject,
          session.host.id, repo.now(), new Date(expires).toISOString());
      }
      repo.audit(session.host.id, "Developer access " + input.action + ": " + input.accountId);
    });
  } else if (method !== "GET") fail(405, "Use GET or POST.");
  assertAdmin();
  send(200, { grants: repo.all("SELECT g.host_id,g.granted_at,g.expires_at,g.revoked_at,h.email FROM admin_access_grants g JOIN hosts h ON h.id=g.host_id ORDER BY g.granted_at DESC") });
  return true;
}
