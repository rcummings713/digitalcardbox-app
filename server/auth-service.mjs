import { createHash, randomUUID } from "node:crypto";
import { AuthProvider } from "./auth-provider.mjs";
import { fail, keys, text } from "./domain/events.mjs";
import { hash, secret, publicHost } from "./domain/identity.mjs";

export const authOptions = (env) => ({
  url: env.SUPABASE_URL || "",
  publishableKey: env.SUPABASE_PUBLISHABLE_KEY || "",
  siteOrigin: env.DCB_AUTH_ORIGIN || env.BILLING_RETURN_ORIGIN || "",
});
export function authReturn(value) {
  if (
    typeof value !== "string" ||
    value.length > 1500 ||
    /[\\\r\n]/.test(value)
  )
    return "/workspace";
  try {
    const u = new URL(value, "https://return.invalid");
    if (
      u.origin === "https://return.invalid" &&
      /^\/(?:workspace(?:\/|$)|admin(?:\/|$)|invitations$|cards$|save-the-dates$)/.test(
        u.pathname,
      )
    )
      return u.pathname + u.search;
  } catch {}
  return "/workspace";
}
export class AuthService {
  constructor(repo, { siteOrigin = "", ...options } = {}) {
    this.repo = repo;
    this.provider = new AuthProvider(options);
    this.pending = new Map();
    try {
      const u = new URL(siteOrigin);
      if (
        u.origin === siteOrigin &&
        (u.protocol === "https:" ||
          (u.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(u.hostname)))
      )
        this.origin = u.origin;
    } catch {}
  }
  credentials(input, signup = false) {
    keys(input, signup ? ["email", "password", "name"] : ["email", "password"]);
    const email = text(input.email, "email address", 254).toLowerCase();
    // Preserve the exact password; leading/trailing whitespace is significant.
    const password = input.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" ||
      password.length < (signup ? 12 : 1) ||
      password.length > 128
    )
      fail(
        422,
        signup
          ? "Enter a valid email and a password of 12–128 characters."
          : "Enter your email and password.",
      );
    return {
      email,
      password,
      ...(signup ? { name: text(input.name, "name", 80) } : {}),
    };
  }
  async register(input) {
    const { email, password, name } = this.credentials(input, true);
    await this.provider.call(
      "signup?redirect_to=" +
        encodeURIComponent(this.origin + "/auth/confirmed"),
      { email, password, data: { full_name: name } },
    );
    return {
      message:
        "Check your email to confirm your account, then sign in. If you already have an account, you can sign in or reset your password.",
    };
  }
  async login(input, session) {
    const creds = this.credentials(input);
    const tokens = await this.provider.call("token?grant_type=password", creds);
    return this.finish(tokens, session, false, true);
  }
  validateTokens(tokens) {
    if (
      typeof tokens.access_token !== "string" ||
      tokens.access_token.length < 10 ||
      tokens.access_token.length > 16384 ||
      typeof tokens.refresh_token !== "string" ||
      tokens.refresh_token.length < 5 ||
      tokens.refresh_token.length > 4096 ||
      !Number.isInteger(tokens.expires_in) ||
      tokens.expires_in < 60 ||
      tokens.expires_in > 86400
    )
      fail(
        503,
        "The account session could not be verified.",
        "auth_unavailable",
      );
    return {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_in: tokens.expires_in,
    };
  }
  async finish(tokens, prior, recovery = false, passwordAuthenticated = false, method = "password") {
    tokens = { ...this.validateTokens(tokens), authentication_method: method };
    const user = await this.provider.verifiedUser(tokens.access_token);
    return this.repo.transaction(() => {
      let link = this.repo.one(
        "SELECT * FROM auth_subjects WHERE issuer=? AND subject=?",
        this.provider.origin,
        user.id,
      );
      const priorHost = prior?.host;
      if (!link) {
        let id = randomUUID();
        const eligible =
          priorHost?.id.startsWith("visitor-") &&
          priorHost.role === "host" &&
          !this.repo.one(
            "SELECT 1 FROM auth_subjects WHERE host_id=?",
            priorHost.id,
          );
        if (eligible) id = priorHost.id;
        const email = user.email.toLowerCase();
        const collision = this.repo.one(
          "SELECT id FROM hosts WHERE email=? COLLATE NOCASE AND id<>?",
          email,
          id,
        );
        if (collision)
          fail(
            409,
            "This email is associated with another account. Contact support; accounts are never merged by email.",
          );
        const name =
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name.trim().slice(0, 80)
            : "My account";
        if (eligible)
          this.repo.run(
            "UPDATE hosts SET email=?,name=? WHERE id=?",
            email,
            name || "My account",
            id,
          );
        else
          this.repo.run(
            "INSERT INTO hosts(id,email,name,role,password_salt,password_hash) VALUES(?,?,?,'host',?,?)",
            id,
            email,
            name || "My account",
            secret(),
            secret(),
          );
        this.repo.run(
          "INSERT INTO auth_subjects VALUES(?,?,?,?,?)",
          this.provider.origin,
          user.id,
          id,
          user.email_confirmed_at,
          this.repo.now(),
        );
        link = { host_id: id };
      }
      const host = this.repo.host(link.host_id);
      if (host.role !== "host")
        fail(403, "Customer sign-in cannot grant administrator access.");
      // Do not silently discard a temporary workspace when signing into a
      // different existing account. A new account can adopt its own live cookie.
      if (
        priorHost?.id.startsWith("visitor-") &&
        !priorHost.registered &&
        priorHost.id !== host.id &&
        this.repo.one(
          "SELECT 1 FROM events WHERE owner_id=? LIMIT 1",
          priorHost.id,
        )
      )
        fail(
          409,
          "This browser has a temporary workspace. Keep it open and sign into your existing account in another browser.",
        );
      const email = user.email.toLowerCase();
      if (
        this.repo.one(
          "SELECT 1 FROM hosts WHERE email=? COLLATE NOCASE AND id<>?",
          email,
          host.id,
        )
      )
        fail(409, "Your verified email needs account support.");
      this.repo.run("UPDATE hosts SET email=? WHERE id=?", email, host.id);
      const token = secret(),
        csrfToken = secret();
      this.repo.putHostSession(
        hash(token),
        host.id,
        csrfToken,
        new Date(this.repo.clock().getTime() + 7 * 86400000).toISOString(),
      );
      if (passwordAuthenticated && !recovery)
        this.repo.run(
          "UPDATE host_sessions SET authenticated_at=? WHERE token_hash=?",
          this.repo.now(),
          hash(token),
        );
      this.repo.run(
        "INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,?)",
        hash(token),
        this.repo.encrypt(JSON.stringify(tokens)),
        this.provider.origin,
        user.id,
        new Date(
          this.repo.clock().getTime() + tokens.expires_in * 1000,
        ).toISOString(),
        this.repo.now(),
        Number(recovery),
      );
      return { token, csrfToken, account: publicHost(this.repo.host(host.id)) };
    });
  }
  async reauthenticate(app, session, input) {
    const host = app.requireHost(session);
    keys(input, ["password"]);
    const password = input.password;
    if (typeof password !== "string" || !password || password.length > 200)
      fail(422, "Enter your current password.");
    const bridge = this.repo.one(
      "SELECT * FROM auth_sessions WHERE token_hash=?",
      session.token_hash,
    );
    let tokens;
    if (bridge) {
      if (bridge.recovery || bridge.issuer !== this.provider.origin)
        fail(401, "Sign in to your verified account again.", "invalid_credentials");
      if ((await this.authenticationMethod(session)) !== "password")
        fail(403, "Confirm with the provider you used to sign in.");
      tokens = { ...this.validateTokens(
        await this.provider.call("token?grant_type=password", {
          email: host.email,
          password,
        }),
      ), authentication_method: "password" };
      const user = await this.provider.verifiedUser(tokens.access_token);
      if (user.id !== bridge.subject)
        fail(403, "Confirm the password for the account currently open.");
    } else {
      const verified = app.identity.authenticate(host.email, password);
      if (!verified || verified.id !== host.id)
        fail(
          401,
          "Confirm your current account password. Temporary workspaces must first be linked to a verified account.",
          "invalid_credentials",
        );
    }
    return this.repo.transaction(() => {
      // The provider call occurs outside the transaction. Recheck that the
      // original local session still exists and belongs to the same actor.
      const current = this.repo.hostSession(session.token_hash);
      if (!current || current.host_id !== host.id)
        fail(401, "Your session ended. Sign in again.", "sign_in_required");
      if (bridge) {
        const currentBridge = this.repo.one(
          "SELECT issuer,subject,recovery FROM auth_sessions WHERE token_hash=?",
          session.token_hash,
        );
        if (
          !currentBridge ||
          currentBridge.recovery ||
          currentBridge.issuer !== bridge.issuer ||
          currentBridge.subject !== bridge.subject
        )
          fail(401, "Your session changed. Sign in again.", "sign_in_required");
        this.repo.run(
          "UPDATE auth_sessions SET tokens_ciphertext=?,access_expires_at=?,checked_at=? WHERE token_hash=?",
          this.repo.encrypt(JSON.stringify(tokens)),
          new Date(this.repo.clock().getTime() + tokens.expires_in * 1000).toISOString(),
          this.repo.now(),
          session.token_hash,
        );
      }
      this.repo.run(
        "UPDATE host_sessions SET authenticated_at=? WHERE token_hash=?",
        this.repo.now(),
        session.token_hash,
      );
      this.repo.audit(host.id, "Sensitive action authentication confirmed.");
      return { authenticated: true };
    });
  }
  async resolve(app, token) {
    const session = app.session(token);
    if (!session) return null;
    const key = hash(token),
      bridge = this.repo.one(
        "SELECT * FROM auth_sessions WHERE token_hash=?",
        key,
      );
    if (!bridge || bridge.recovery) return bridge?.recovery ? null : session;
    if (!this.pending.has(key)) {
      const work = (async () => {
        let tokens = JSON.parse(this.repo.decrypt(bridge.tokens_ciphertext));
        try {
          let expires = bridge.access_expires_at;
          if (Date.parse(expires) <= this.repo.clock().getTime() + 60000) {
            tokens = await this.provider.call(
              "token?grant_type=refresh_token",
              { refresh_token: tokens.refresh_token },
            );
            tokens = { ...this.validateTokens(tokens), authentication_method: JSON.parse(this.repo.decrypt(bridge.tokens_ciphertext)).authentication_method };
            expires = new Date(
              this.repo.clock().getTime() + tokens.expires_in * 1000,
            ).toISOString();
          } else if (
            Date.parse(bridge.checked_at) >
            this.repo.clock().getTime() - 60000
          )
            return session;
          const user = await this.provider.verifiedUser(tokens.access_token);
          if (
            user.id !== bridge.subject ||
            bridge.issuer !== this.provider.origin
          )
            fail(401, "Please sign in again.", "invalid_credentials");
          this.repo.run(
            "UPDATE auth_sessions SET tokens_ciphertext=?,access_expires_at=?,checked_at=? WHERE token_hash=?",
            this.repo.encrypt(JSON.stringify(tokens)),
            expires,
            this.repo.now(),
            key,
          );
          return app.session(token);
        } catch (e) {
          if ([401, 403].includes(e.status)) {
            this.repo.dropHostSession(key);
            return null;
          }
          throw e;
        }
      })();
      this.pending.set(key, work);
      work.finally(() => this.pending.delete(key)).catch(() => {});
    }
    return this.pending.get(key);
  }
  cancelVerification(input, session) {
    keys(input, ["state"]);
    if (typeof input.state !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(input.state))
      fail(422, "Invalid verification.");
    return this.repo.transaction(() => {
      const flow = this.repo.one("SELECT * FROM auth_flows WHERE token_hash=?", hash(input.state));
      if (flow) {
        const stored = this.repo.decrypt(flow.verifier_ciphertext);
        if (stored.startsWith("{") && JSON.parse(stored).session === session.token_hash)
          this.repo.run("DELETE FROM auth_flows WHERE token_hash=?", hash(input.state));
      }
      return { cancelled: true };
    });
  }
  async authenticationMethod(session) {
    const bridge = this.repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", session.token_hash);
    if (!bridge) return "password";
    if (bridge.recovery || bridge.issuer !== this.provider.origin)
      fail(401, "Sign in again before confirming your identity.", "sign_in_required");
    const tokens = JSON.parse(this.repo.decrypt(bridge.tokens_ciphertext));
    let method = tokens.authentication_method;
    if (!method) {
      // Compatibility with existing encrypted bridges. Only provider-owned
      // app_metadata is used, never editable user_metadata or an email match.
      const user = await this.provider.verifiedUser(tokens.access_token);
      if (user.id !== bridge.subject) fail(403, "Your account changed. Sign in again.");
      method = user.app_metadata?.provider;
    }
    if (["google", "apple"].includes(method)) return method;
    if (!method || ["email", "password"].includes(method)) return "password";
    fail(403, "Sign in again using your account provider.");
  }
  async begin(input, prior, reauthentication = false) {
    keys(input, ["provider", "returnTo"]);
    if (!["google", "apple"].includes(input.provider))
      fail(422, "Choose Google or Apple.");
    let binding;
    if (reauthentication) {
      if (!prior || (await this.authenticationMethod(prior)) !== input.provider)
        fail(403, "Use the provider for the account currently open.");
      const bridge = this.repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", prior.token_hash);
      if (!bridge || bridge.recovery) fail(403, "Sign in again.");
      binding = { session: prior.token_hash, subject: bridge.subject };
    }
    const settings = await this.provider.settings();
    if (!settings[input.provider] || !this.origin)
      fail(
        503,
        "This sign-in option is not available yet.",
        "auth_not_configured",
      );
    const token = secret(),
      verifier = secret() + secret(),
      next = authReturn(input.returnTo);
    this.repo.run(
      "DELETE FROM auth_flows WHERE expires_at<=?",
      this.repo.now(),
    );
    this.repo.run(
      "INSERT INTO auth_flows VALUES(?,?,?,?,?,?)",
      hash(token),
      this.repo.encrypt(binding ? JSON.stringify({ verifier, ...binding }) : verifier),
      input.provider,
      next,
      prior?.host?.id || null,
      new Date(this.repo.clock().getTime() + 600000).toISOString(),
    );
    const url = new URL(this.provider.origin + "/auth/v1/authorize");
    url.searchParams.set("provider", input.provider);
    url.searchParams.set(
      "redirect_to",
      this.origin + "/auth/callback?state=" + token + (binding ? "&verification=1" : ""),
    );
    url.searchParams.set(
      "code_challenge",
      createHash("sha256").update(verifier).digest("base64url"),
    );
    url.searchParams.set("code_challenge_method", "s256");
    // Google supports account selection, not prompt=login. Apple supplies its
    // own interactive authorization. Neither is described as provider MFA.
    if (binding && input.provider === "google") url.searchParams.set("prompt", "select_account");
    return { token, url: url.href };
  }
  async callback(input, cookie, prior, reauthentication = false) {
    keys(input, ["code", "state"]);
    if (
      typeof cookie !== "string" ||
      cookie !== input.state ||
      !/^[A-Za-z0-9_-]{43}$/.test(cookie) ||
      typeof input.code !== "string" ||
      !input.code ||
      input.code.length > 2048
    )
      fail(
        400,
        "This sign-in link is invalid. Start sign-in again.",
        "oauth_state_invalid",
      );
    const flow = this.repo.transaction(() => {
      const value = this.repo.one(
        "SELECT * FROM auth_flows WHERE token_hash=? AND expires_at>?",
        hash(cookie),
        this.repo.now(),
      );
      if (!value)
        fail(
          400,
          "This sign-in link expired or was already used. Start again.",
          "oauth_state_invalid",
        );
      const stored = this.repo.decrypt(value.verifier_ciphertext);
      const binding = stored.startsWith("{") ? JSON.parse(stored) : null;
      if (Boolean(binding) !== reauthentication || (binding && binding.session !== prior?.token_hash))
        fail(403, "This verification belongs to a different browser session. Start again.");
      if (binding?.claimed) fail(400, "This verification was already used. Start again.", "oauth_state_invalid");
      if (binding) this.repo.run("UPDATE auth_flows SET verifier_ciphertext=? WHERE token_hash=?",
        this.repo.encrypt(JSON.stringify({ ...binding, claimed: true })), hash(cookie));
      else this.repo.run("DELETE FROM auth_flows WHERE token_hash=?", hash(cookie));
      return value;
    });
    if ((flow.prior_host_id || null) !== (prior?.host?.id || null))
      fail(
        403,
        "Your browser account changed during sign-in. Please start again.",
      );
    const stored = this.repo.decrypt(flow.verifier_ciphertext);
    const binding = stored.startsWith("{") ? JSON.parse(stored) : null;
    const tokens = await this.provider.call("token?grant_type=pkce", {
      auth_code: input.code,
      code_verifier: binding ? binding.verifier : stored,
    });
    if (binding) {
      const checked = this.validateTokens(tokens);
      const user = await this.provider.verifiedUser(checked.access_token);
      if (user.id !== binding.subject || !user.identities?.some((identity) => identity.provider === flow.provider))
        fail(403, "Choose the same account you used to sign in. Your pending action has not been completed.");
      return this.repo.transaction(() => {
        const liveFlow = this.repo.one("SELECT 1 FROM auth_flows WHERE token_hash=? AND expires_at>?", hash(cookie), this.repo.now());
        const current = this.repo.hostSession(binding.session);
        const bridge = this.repo.one("SELECT * FROM auth_sessions WHERE token_hash=?", binding.session);
        if (!liveFlow || !current || current.host_id !== flow.prior_host_id || !bridge || bridge.recovery ||
            bridge.subject !== binding.subject || bridge.issuer !== this.provider.origin)
          fail(401, "Your session ended or changed. Sign in again.", "sign_in_required");
        this.repo.run("UPDATE auth_sessions SET tokens_ciphertext=?,access_expires_at=?,checked_at=? WHERE token_hash=?",
          this.repo.encrypt(JSON.stringify({ ...checked, authentication_method: flow.provider })),
          new Date(this.repo.clock().getTime() + checked.expires_in * 1000).toISOString(), this.repo.now(), binding.session);
        this.repo.run("UPDATE host_sessions SET authenticated_at=? WHERE token_hash=?", this.repo.now(), binding.session);
        this.repo.run("DELETE FROM auth_flows WHERE token_hash=?", hash(cookie));
        this.repo.audit(current.host_id, "Sensitive action authentication confirmed.");
        return { authenticated: true };
      });
    }
    return {
      ...(await this.finish(tokens, prior, false, false, flow.provider)),
      returnTo: flow.return_path,
    };
  }
  async recover(input) {
    keys(input, ["email"]);
    const email = text(input.email, "email address", 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(422, "Enter your email address.");
    await this.provider.call(
      "recover?redirect_to=" +
        encodeURIComponent(this.origin + "/auth/recover"),
      { email },
    );
    return {
      message:
        "If that email has an account, you will receive a password-reset link.",
    };
  }
  async reset(input) {
    keys(input, ["tokenHash", "password"]);
    if (
      typeof input.tokenHash !== "string" ||
      !/^[A-Za-z0-9_-]{20,256}$/.test(input.tokenHash) ||
      typeof input.password !== "string" ||
      input.password.length < 12 ||
      input.password.length > 128
    )
      fail(422, "Use a valid reset link and a password of 12–128 characters.");
    const tokens = await this.provider.call("verify", {
      token_hash: input.tokenHash,
      type: "recovery",
    });
    this.validateTokens(tokens);
    const user = await this.provider.verifiedUser(tokens.access_token);
    await this.provider.call(
      "user",
      { password: input.password },
      tokens.access_token,
      "PUT",
    );
    // Password recovery revokes all of this provider subject's local bridges.
    const rows = this.repo.all(
      "SELECT token_hash FROM auth_sessions WHERE issuer=? AND subject=?",
      this.provider.origin,
      user.id,
    );
    for (const row of rows) this.repo.dropHostSession(row.token_hash);
    try {
      await this.provider.call("logout?scope=global", {}, tokens.access_token);
    } catch {}
    return {
      message: "Your password was updated. Sign in with your new password.",
    };
  }
  async logout(token) {
    if (!token) return;
    const key = hash(token),
      row = this.repo.one(
        "SELECT tokens_ciphertext FROM auth_sessions WHERE token_hash=?",
        key,
      );
    this.repo.dropHostSession(key);
    if (row)
      try {
        const tokens = JSON.parse(this.repo.decrypt(row.tokens_ciphertext));
        await this.provider.call(
          "logout?scope=local",
          {},
          tokens.access_token,
          "POST",
          3000,
        );
      } catch {}
  }
}
