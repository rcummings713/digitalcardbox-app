import { ManagedAccounts } from "./ManagedAccounts";
import { ProviderButton } from "./ProviderButton";
import { designContinuation } from "../modules/design/contracts";
import { useState } from "react";
import { dataMode } from "./api";
import { Link, go } from "./shared";
import { useStore } from "./state";
export function SignIn({
  returnTo = "/workspace",
  showChoices = false,
}: {
  returnTo?: string;
  showChoices?: boolean;
}) {
  const { actions, busy, notify, account, configuration, ready } = useStore();
  const [email, setEmail] = useState(
    new URLSearchParams(location.search).get("access") === "operator" ||
      returnTo.startsWith("/admin")
      ? "operator@digitalcardbox.test"
      : "host@digitalcardbox.test",
  );
  const [password, setPassword] = useState("");
  const next = /^\/(workspace|admin)(\/|\?|$)/.test(returnTo)
    ? returnTo
    : "/workspace";
  async function signIn(address: string, value: string) {
    if (await actions.login(address, value)) go(next);
  }
  if (!ready) return <p role="status">Loading sign-in options…</p>;
  if (dataMode === "server" && !configuration.connected)
    return <p role="status">Sign-in is temporarily unavailable. Reload this page to try again.</p>;
  if (configuration.hosted && configuration.reviewSessions && next.startsWith("/admin") &&
    new URLSearchParams(location.search).get("access") !== "operator")
    return <ManagedAccounts returnTo={next} />;
  if (
    configuration.hosted &&
    !configuration.reviewSessions &&
    (next.startsWith("/admin") ||
      new URLSearchParams(location.search).get("access") === "operator")
  )
    return (
      <section className="panel sign-in-panel">
        <p className="eyebrow">Protected operations</p>
        <h1>Administrator access</h1>
        <p>
          Production administration is available only through the business’s
          protected provider consoles. Contact the application owner for access.
        </p>
        <Link className="secondary" to="/">
          Return home
        </Link>
      </section>
    );
  if (
    configuration.hosted &&
    !next.startsWith("/admin") &&
    new URLSearchParams(location.search).get("access") !== "operator" &&
    (!account || (!account.registered && account.role !== "operator"))
  )
    return <ManagedAccounts returnTo={next} create={showChoices} />;
  if (account)
    return (
      <section className="panel sign-in-panel">
        <p className="eyebrow">Welcome back</p>
        <h1>Your memories are waiting.</h1>
        <p>Signed in as {account.email}.</p>
        <div className="returning-account-actions">
          <Link className="primary" to={next}>
            Open your workspace
          </Link>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => actions.logout()}
          >
            Sign out
          </button>
        </div>
      </section>
    );
  return (
    <section className="panel sign-in-panel">
      <p className="eyebrow">Your private card box</p>
      <h1>{showChoices ? "Make room for a memory." : "Welcome back."}</h1>
      {showChoices && (
        <div className="provider-list">
          {(["apple", "google", "amazon"] as const).map((provider) => (
            <ProviderButton
              key={provider}
              provider={provider}
              onClick={() =>
                notify(
                  `${provider[0].toUpperCase() + provider.slice(1)} sign-in is not connected yet. Use the continue option below.`,
                )
              }
            />
          ))}
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void signIn(email, password);
        }}
      >
        <label htmlFor="host-email">Email address</label>
        <input
          id="host-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={254}
        />
        <label htmlFor="host-password">Password</label>
        <input
          id="host-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          maxLength={200}
        />
        <button className="primary full" disabled={busy}>
          {busy ? "Opening your workspace…" : "Sign in"}
        </button>
      </form>
      <div className="account-skip">
        <button
          className="secondary full"
          disabled={busy}
          onClick={async () => {
            if (configuration.reviewSessions) {
              if (await actions.startReview()) go(next);
            } else
              await signIn("host@digitalcardbox.test", "CardBoxReview!2026");
          }}
        >
          {configuration.reviewSessions
            ? "Continue without signing in"
            : "Continue with test host ↗"}
        </button>
        <p className="small">
          {configuration.reviewSessions
            ? "Start a private test workspace saved to this browser for seven days. Share your invitation to test with guests. Use fictional event information."
            : "Skip account setup. Test cards are saved on this development server; no payments are enabled."}
        </p>
      </div>
      {!configuration.hosted && (
        <details>
          <summary>Test account details</summary>
          <p className="small">
            Host: <code>host@digitalcardbox.test</code>
            <br />
            Second host: <code>other@digitalcardbox.test</code>
            <br />
            Administrator: <code>operator@digitalcardbox.test</code>
            <br />
            Password for these local accounts: <code>CardBoxReview!2026</code>
          </p>
        </details>
      )}
      <p className="small">
        Use fictional information while testing.{" "}
        <Link to="/privacy">Privacy notice</Link>
      </p>
    </section>
  );
}
export function ConnectedStart() {
  const occasion =
    new URLSearchParams(location.search).get("occasion") || "Wedding";
  return (
    <SignIn
      showChoices
      returnTo={
        "/workspace/new?occasion=" +
        encodeURIComponent(occasion) +
        designContinuation(location.search)
      }
    />
  );
}
