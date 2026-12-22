import { keepsakePriceMinor } from "../modules/billing/pricing";
import { lazy, Suspense, useEffect, useState } from "react";
import { request } from "./api";
import { Link, Heading } from "./shared";
import { useStore } from "./state";

const DesignerStudio = lazy(() => import("./artist/DesignerStudio"));
type Factor = { id: string; name: string };
type Access = { role: "owner" | "developer" | "designer"; designer?:boolean; verified: boolean; factors: Factor[] };
type Promotion = {
  code: string; name: string; kind: string; value: number; product: string; audience: string;
  starts_at: string; ends_at: string; max_uses: number; reserved: number; completed: number; gross_minor: number; enabled: number;
};
type Grant = { host_id: string; email: string; expires_at: string; revoked_at: string | null };
const money = (minor: number) => (minor / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const localDate = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function PromotionAdmin() {
  const { account } = useStore();
  const [access, setAccess] = useState<Access>();
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [factorId, setFactorId] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState<"promotions" | "access">("promotions");
  const [studio,setStudio] = useState(false);
  const [diagnostics, setDiagnostics] = useState<Record<string, boolean>>();
  const [kind, setKind] = useState("price");
  const [audience, setAudience] = useState("public");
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
      const [p, g] = await Promise.all([
        request<{promotions: Promotion[]}>("/api/admin/promotions"),
        request<{grants: Grant[]}>("/api/admin/access"),
      ]);
      setPromotions(p.promotions);
      setGrants(g.grants);
    }
  }
  async function act(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  useEffect(() => { void act(load); }, [account?.id]);
  return <div className="admin-content promotion-admin">
    <Heading title="Administration" eyebrow="TheDigitalCardBox" />
    {error && <p className="notice" role="alert">{error}</p>}
    {!access && !busy && <Link to="/workspace/account">Return to your account</Link>}
    {access && !access.verified && <section className="panel">
      <h2>Verify your authenticator</h2>
      {access.factors.length === 0 && !secret && <button className="primary" disabled={busy} onClick={() => void act(async () => {
        const e = await mutate<{factorId: string; secret: string}>("/api/admin/mfa", {action: "enroll"});
        setFactorId(e.factorId); setSecret(e.secret);
      })}>Set up an authenticator</button>}
      {secret && <p>In your authenticator app, add a time-based account named DigitalCardBox and enter this setup key <strong>{secret}</strong>.</p>}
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
        <p>{access.role === "owner" ? "Manage templates, artists, publication and earlier versions." : "Open your assigned collections and submit artwork for review."}</p>
        <button className="primary" onClick={()=>setStudio(true)}>Open Designer Studio</button>
        {studio && <Suspense fallback={<p>Opening studio…</p>}><DesignerStudio key={account?.id} owner={access.role==="owner"} close={()=>setStudio(false)}/></Suspense>}
      </section>}
    {access?.verified && access.role === "developer" && <section className="panel">
      <h2>Developer access</h2><p>Your account is authorized for internal complimentary checkout. Use the internal promotion code supplied by the owner when testing a purchase.</p>
      <Link to="/cards">Test a card</Link>
      <h3>Checkout diagnostics</h3>
      <button className="secondary" disabled={busy} onClick={() => void act(async () => { setDiagnostics(await request<Record<string, boolean>>("/api/admin/diagnostics")); })}>Check provider readiness</button>
      {diagnostics && <dl className="purchase-details">{Object.entries({testMode: "Sandbox mode",checkoutEnabled: "Checkout enabled",pricingVerified: "Stripe prices verified",webhookSettingsVerified: "Webhook settings verified",webhookDeliveryVerified: "Signed webhook received"}).map(([key,label]) => <div key={key}><dt>{label}</dt><dd>{diagnostics[key] ? "Yes" : "No"}</dd></div>)}</dl>}
    </section>}
    {access?.verified && access.role === "owner" && <>
      <nav className="admin-tabs" aria-label="Management"><button aria-current={page === "promotions" ? "page" : undefined} onClick={() => setPage("promotions")}>Promotions</button><button aria-current={page === "access" ? "page" : undefined} onClick={() => setPage("access")}>Developer access</button></nav>
      {page === "promotions" ? <>
        <section className="panel"><h2>Create a promotion</h2>
          <form className="form-grid" onSubmit={event => {
            event.preventDefault(); const f = new FormData(event.currentTarget);
            const date = (key: string) => new Date(String(f.get(key))).toISOString();
            void act(async () => {
              const result = await mutate<{promotions: Promotion[]}>("/api/admin/promotions", {
                code: f.get("code"), name: f.get("name"), kind, value: Math.round(Number(f.get("value")) * (kind === "percent" ? 1 : 100)),
                product: f.get("product"), audience, ...(audience === "customer" ? {targetAccountId: f.get("customer")} : {}),
                startsAt: date("starts"), endsAt: date("ends"), maxUses: Number(f.get("limit")),
              });
              setPromotions(result.promotions);
            });
          }}>
            <label>Promotion name<input name="name" placeholder="Holiday card offer" maxLength={80} required /></label>
            <label>Code<input name="code" placeholder="HOLIDAY2026" pattern="[A-Za-z0-9_-]{3,40}" required /></label>
            <label>Discount type<select value={kind} onChange={e => setKind(e.target.value)}><option value="price">Fixed sale price</option><option value="amount">Dollars off</option><option value="percent">Percentage off</option></select></label>
            <label>{kind === "percent" ? "Percent" : "Amount in USD"}<input key={kind} name="value" type="number" defaultValue={kind === "percent" ? 100 : 1} min="0" max={kind === "percent" ? 100 : keepsakePriceMinor / 100} step={kind === "percent" ? 1 : 0.01} required /></label>
            <label>Products<select name="product"><option value="premium-card">Greeting cards</option><option value="event-book">Keepsake books</option><option value="all">All products</option></select></label>
            <label>Audience<select value={audience} onChange={e => setAudience(e.target.value)}><option value="public">Anyone with the code</option><option value="customer">Specific verified account</option><option value="internal">Owner and approved developers</option></select></label>
            {audience === "customer" && <label>Customer account ID<input name="customer" required /></label>}
            <label>Start (local time)<input type="datetime-local" name="starts" defaultValue={localDate(new Date())} required /></label>
            <label>End (local time)<input type="datetime-local" name="ends" defaultValue={localDate(new Date(Date.now() + 14 * 86400000))} required /></label>
            <label>Maximum reserved orders<input name="limit" type="number" min="1" max="100000" defaultValue="100" required /></label>
            <button className="primary" disabled={busy}>Create promotion</button>
          </form>
          <p className="small">Each order reserves one use when its price is quoted. Pausing a promotion prevents new quotes.</p>
        </section>
        <section className="panel"><h2>Promotions</h2>
          {promotions.length === 0 && <p>No promotions have been created.</p>}
          {promotions.map(p => <article className="flag-row" key={p.code}>
            <div><h3>{p.name} · {p.code}</h3><p>{p.kind === "percent" ? p.value + "% off" : money(p.value) + (p.kind === "amount" ? " off" : " sale price")} · {p.audience} · {p.product}</p>
              <p>{new Date(p.starts_at).toLocaleString()} – {new Date(p.ends_at).toLocaleString()}</p>
              <p>{p.reserved}/{p.max_uses} reserved · {p.completed} completed · {money(p.gross_minor)} gross sales</p></div>
            <div className="promotion-actions"><button className="secondary" onClick={() => void act(async () => { await navigator.clipboard.writeText(p.code); })}>Copy code</button><button className="secondary" disabled={busy} onClick={() => void act(async () => {
              const result = await mutate<{promotions: Promotion[]}>("/api/admin/promotions", {code: p.code, enabled: !p.enabled}, "PATCH");
              setPromotions(result.promotions);
            })}>{p.enabled ? "Pause" : "Enable"}</button></div>
          </article>)}
        </section>
      </> : <section className="panel"><h2>Developer access</h2>
        <p>Have the developer sign up, confirm their email, and share the account ID from their profile. Grants allow authenticator-protected internal testing.</p>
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
    </>}
  </div>;
}
