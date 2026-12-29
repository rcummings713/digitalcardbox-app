import { lazy, Suspense, useEffect, useState } from "react";
import { request } from "./api";
import { Link, Heading } from "./shared";
import { useStore } from "./state";

const DesignerStudio = lazy(() => import("./artist/DesignerStudio"));
type Factor = { id: string; name: string };
type Access = { role: "owner" | "developer" | "designer" | "studio-admin"; studioExpiresAt?:string; designer?:boolean; verified: boolean; factors: Factor[] };
type Grant = { host_id: string; email: string; expires_at: string; revoked_at: string | null };
const localDate = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

const studioAuthenticatorAccount = "TheDigitalCardBox";
const studioAuthenticatorIssuer = "TheDigitalCardBox DEV";

function StudioSetup({ secret }: { secret: string }) {
  const [qr, setQr] = useState("");
  useEffect(() => {
    let active = true;
    const issuer = encodeURIComponent(studioAuthenticatorIssuer);
    const account = encodeURIComponent(studioAuthenticatorAccount);
    const uri = `otpauth://totp/${issuer}:${account}?issuer=${issuer}&secret=${encodeURIComponent(secret)}`;
    void import("qrcode").then(module => module.default.toDataURL(uri, { width: 220, margin: 4 }))
      .then(value => { if (active) setQr(value); }).catch(() => {});
    return () => { active = false; };
  }, [secret]);
  return <div>
    {qr && <><p>Scan this code in your authenticator app.</p>
      <img width={220} height={220} src={qr} alt="Authenticator setup for DEV Studio" /></>}
    <details><summary>Enter the setup key manually</summary>
      <p>Add a time-based account named {studioAuthenticatorAccount}.</p>
      <strong style={{ overflowWrap: "anywhere" }}>{secret}</strong>
    </details>
    <p>Keep the setup key and QR code private. Enter the current code below.</p>
  </div>;
}

export function PromotionAdmin() {
  const { account } = useStore();
  const [access, setAccess] = useState<Access>();
  const [grants, setGrants] = useState<Grant[]>([]);
  const [factorId, setFactorId] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [studio,setStudio] = useState(false);
  async function csrf() {
    return (await request<{csrfToken: string}>("/api/session")).csrfToken;
  }
  async function mutate<T>(path: string, body: unknown, method = "POST") {
    return request<T>(path, {method, body: JSON.stringify(body)}, await csrf());
  }
  async function load() {
    const result = await request<Access>("/api/admin/mfa");
    setAccess(result);
    setFactorId(result.factors[0]?.id || "");
    if (result.role === "owner" && result.verified) {
      const g = await request<{grants: Grant[]}>("/api/admin/access");
      setGrants(g.grants);
    }
  }
  async function act(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  useEffect(() => { void act(load); }, [account?.id]);
  return <div className="admin-content promotion-admin">
    <Heading title="Admin tools" eyebrow="TheDigitalCardBox" />
    {error && <p className="notice" role="alert">{error}</p>}
    {!access && !busy && <Link to="/workspace/account">Return to your account</Link>}
    {access?.role === "studio-admin" && access.studioExpiresAt && <p className="notice">
      DEV Studio administrator until {new Date(access.studioExpiresAt).toLocaleString()}. Use your own authenticator.
    </p>}
    {access && !access.verified && <section className="panel">
      <h2>Verify your authenticator</h2>
      {access.factors.length === 0 && !secret && <button className="primary" disabled={busy} onClick={() => void act(async () => {
        const e = await mutate<{factorId: string; secret: string}>("/api/admin/mfa", {action: "enroll"});
        setFactorId(e.factorId); setSecret(e.secret);
      })}>Set up an authenticator</button>}
      {secret && access.role === "studio-admin" && <StudioSetup key={secret} secret={secret} />}
      {secret && access.role !== "studio-admin" && <p>In your authenticator app, add a time-based account named DigitalCardBox and enter this setup key <strong>{secret}</strong>.</p>}
      {access.factors.length > 1 && <label>Authenticator<select value={factorId} onChange={e => setFactorId(e.target.value)}>{access.factors.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
      {factorId && <form onSubmit={e => { e.preventDefault(); void act(async () => {
        await mutate("/api/admin/mfa", {action: "verify", factorId, code});
        setSecret(""); setCode(""); await load();
      }); }}>
        <label>Six-digit code<input value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
        <button className="primary" disabled={busy}>Verify</button>
      </form>}
    </section>}
    {access?.verified && (access.role === "owner" || access.designer || access.role === "designer") &&
      <section className="panel"><h2>Designer Studio</h2>
        <p>{access.role === "owner" ? "Manage templates, artists, publication and earlier versions."
          : access.role === "studio-admin" ? "Review and publish your own designs, or load a prepared DEV gallery."
          : "Open your assigned collections and submit artwork for review."}</p>
        <button className="primary" onClick={()=>setStudio(true)}>Open Designer Studio</button>
        {studio && <Suspense fallback={<p>Opening studio…</p>}><DesignerStudio key={account?.id} owner={access.role==="owner"} close={()=>setStudio(false)}/></Suspense>}
      </section>}
    {access?.verified && access.role === "owner" && <section className="panel"><h2>Developer access</h2>
        <p>Developers can create and submit designs in DEV. Grant artist access separately to assign existing templates.</p>
        <form className="form-grid" onSubmit={event => {
          event.preventDefault(); const f = new FormData(event.currentTarget);
          void act(async () => {
            const g = await mutate<{grants: Grant[]}>("/api/admin/access", {action: "grant", accountId: f.get("accountId"), expectedEmail: f.get("email"), expiresAt: new Date(String(f.get("expires"))).toISOString()});
            setGrants(g.grants);
          });
        }}>
          <label>Developer account ID<input name="accountId" required /></label>
          <label>Verified developer email<input name="email" type="email" required /></label>
          <label>Expires (local time)<input name="expires" type="datetime-local" defaultValue={localDate(new Date(Date.now() + 30 * 86400000))} required /></label>
          <button className="primary" disabled={busy}>Grant developer access</button>
        </form>
        {grants.map(g => <article key={g.host_id} className="flag-row"><div><strong>{g.email}</strong><p>{g.revoked_at ? "Revoked" : "Expires " + new Date(g.expires_at).toLocaleString()}</p></div>
          {!g.revoked_at && <button className="secondary" disabled={busy} onClick={() => void act(async () => {
            const result = await mutate<{grants: Grant[]}>("/api/admin/access", {action: "revoke", accountId: g.host_id});
            setGrants(result.grants);
          })}>Revoke</button>}</article>)}
      </section>}
  </div>;
}
