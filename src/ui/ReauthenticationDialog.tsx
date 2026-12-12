import { useEffect, useRef, useState } from "react";
import { request } from "./api";
import { registerReauthenticationChallenge } from "./reauthentication";
import { useStore } from "./state";
import { go } from "./shared";
import { ProviderButton } from "./ProviderButton";

// The request broker retains the original form/action while the server checks
// the current account through its sign-in method. No cookie or CSRF is replaced.
export function ReauthenticationDialog() {
  const { account } = useStore();
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<((confirmed: boolean) => void)[]>([]);
  const activeToken = useRef("");
  const generation = useRef(0);
  const authenticationRequest = useRef<AbortController | null>(null);
  const previousAccount = useRef(account?.id);
  const [csrfToken, setCsrfToken] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<"password" | "google" | "apple" | null>(null);
  const [providerPending, setProviderPending] = useState(false);
  const providerFlow = useRef<{ state: string; token: string; channel: BroadcastChannel; popup: Window; timer: ReturnType<typeof setTimeout> } | null>(null);
  function closeProvider(cancel = false) {
    const flow = providerFlow.current;
    providerFlow.current = null;
    setProviderPending(false);
    if (!flow) return;
    clearTimeout(flow.timer);
    flow.channel.postMessage({ finished: true });
    flow.channel.close();
    flow.popup.close();
    if (cancel) void request("/api/auth/reauthenticate/cancel", {
      method: "POST", body: JSON.stringify({ state: flow.state }),
    }, flow.token, false).catch(() => {});
  }
  const temporary = account?.id.startsWith("visitor-") && !account.registered;
  function finish(confirmed: boolean) {
    closeProvider(!confirmed);
    generation.current++;
    authenticationRequest.current?.abort();
    authenticationRequest.current = null;
    const callbacks = pending.current.splice(0);
    activeToken.current = "";
    setPassword("");
    setError("");
    setCsrfToken("");
    setBusy(false);
    dialog.current?.close();
    for (const callback of callbacks) callback(confirmed);
  }
  useEffect(() => {
    const unregister = registerReauthenticationChallenge(
      (token) => new Promise<boolean>((resolve) => {
        if (activeToken.current && activeToken.current !== token) {
          closeProvider(true);
          generation.current++;
          authenticationRequest.current?.abort();
          for (const callback of pending.current.splice(0)) callback(false);
          setPassword("");
          setError("");
          setBusy(false);
        }
        pending.current.push(resolve);
        activeToken.current = token;
        setCsrfToken(token);
      }),
    );
    return () => {
      closeProvider(true);
      unregister();
      generation.current++;
      authenticationRequest.current?.abort();
      for (const callback of pending.current.splice(0)) callback(false);
    };
  }, []);
  useEffect(() => {
    if (!csrfToken) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    setMethod(null);
    let active = true;
    if (!temporary) void request<{ method: "password" | "google" | "apple" }>("/api/auth/reauthenticate")
      .then((result) => { if (active) setMethod(result.method); })
      .catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [csrfToken, temporary]);
  useEffect(() => {
    if (previousAccount.current !== account?.id) {
      previousAccount.current = account?.id;
      if (pending.current.length) finish(false);
      else setPassword("");
    }
  }, [account?.id]);
  async function confirmProvider() {
    if (busy || providerPending || !method || method === "password") return;
    const popup = window.open("about:blank", "_blank", "popup,width=520,height=720");
    if (!popup) { setError("Allow a sign-in window for this site, then try again. Your form is still here."); return; }
    setBusy(true);
    setError("");
    const currentGeneration = generation.current;
    const token = csrfToken;
    try {
      const result = await request<{ url: string; state: string }>("/api/auth/reauthenticate/oauth", {
        method: "POST", body: JSON.stringify({ provider: method }),
      }, token, false);
      if (generation.current !== currentGeneration) { popup.close(); return; }
      const url = new URL(result.url);
      if (url.protocol !== "https:" || !url.pathname.endsWith("/auth/v1/authorize"))
        throw new Error("The sign-in destination could not be verified.");
      const channel = new BroadcastChannel("dcb-verification-" + result.state);
      const timer = setTimeout(() => {
        closeProvider(true);
        setError("Verification expired. Please try again. Your form is still here.");
      }, 600000);
      providerFlow.current = { state: result.state, token, channel, popup, timer };
      channel.onmessage = async (event: MessageEvent) => {
        if (generation.current !== currentGeneration || providerFlow.current?.state !== result.state) return;
        if (event.data?.error) {
          closeProvider(true);
          setError("Verification was cancelled or could not be completed. Please try again.");
          return;
        }
        if (event.data?.state !== result.state || typeof event.data?.code !== "string") return;
        channel.onmessage = null;
        setBusy(true);
        const controller = new AbortController();
        authenticationRequest.current = controller;
        try {
          await request("/api/auth/reauthenticate/callback", {
            method: "POST", body: JSON.stringify({ state: result.state, code: event.data.code }),
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
          }, token, false);
          if (generation.current !== currentGeneration) return;
          finish(true);
        } catch (failure) {
          if (generation.current !== currentGeneration) return;
          closeProvider(true);
          setError(failure instanceof Error ? failure.message : "Your identity could not be confirmed.");
          setBusy(false);
        }
      };
      setProviderPending(true);
      popup.location.replace(url.href);
      setBusy(false);
    } catch (failure) {
      popup.close();
      if (generation.current !== currentGeneration) return;
      closeProvider(true);
      setError(failure instanceof Error ? failure.message : "Verification could not be started.");
      setBusy(false);
    }
  }
  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const currentGeneration = generation.current;
    const token = csrfToken;
    const controller = new AbortController();
    authenticationRequest.current = controller;
    try {
      await request(
        "/api/auth/reauthenticate",
        { method: "POST", body: JSON.stringify({ password }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]) },
        csrfToken,
      );
      if (generation.current !== currentGeneration || activeToken.current !== token) return;
      finish(true);
    } catch (failure) {
      if (generation.current !== currentGeneration || activeToken.current !== token) return;
      setPassword("");
      setError(failure instanceof Error ? failure.message : "Your password could not be confirmed.");
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="panel sign-in-panel"
      aria-labelledby="reauthentication-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) finish(false); }}
    >
      <h2 id="reauthentication-title">Confirm it’s you.</h2>
      <p>Confirm your identity before publishing, changing gift destinations or exporting private cards.</p>
      {account && <p className="small">Account: {account.email}</p>}
      {!temporary && !method && <p role="status">Checking your sign-in method…</p>}
      {!temporary && method && method !== "password" && <>
        <p>Use the same {method === "google" ? "Google" : "Apple"} account you used to sign in. Your form will stay open.</p>
        <div className="provider-list">
          <ProviderButton provider={method} disabled={busy || providerPending} onClick={confirmProvider}
            label={providerPending ? "Waiting for verification…" : `Confirm with ${method === "google" ? "Google" : "Apple"}`} />
        </div>
      </>}
      {!temporary && method === "password" && <form onSubmit={confirm}>
        <label htmlFor="reauthentication-password">Current password</label>
        <input
          id="reauthentication-password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={busy}
        />
        <div className="button-row">
          <button className="primary" disabled={busy}>{busy ? "Confirming…" : "Confirm password"}</button>
        </div>
      </form>}
      {temporary ? <>
        <p>Link this temporary workspace to a verified host account before continuing. Your saved events stay with it.</p>
        <button className="primary" onClick={() => { finish(false); go("/auth/register"); }}>Create a host account</button>
        <button className="secondary" onClick={() => finish(false)}>Cancel</button>
      </> : <>
        {error && <p role="alert">{error}</p>}
        <button className="secondary" type="button" disabled={busy} onClick={() => finish(false)}>Cancel</button>
      </>}
    </dialog>
  );
}
