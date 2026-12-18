import { useState } from "react";
import { textLimits } from "../modules/limits";
import { FieldLimit } from "./FieldLimit";
import type { FormEvent } from "react";
import { AccountBilling } from "./AccountBilling";
import { initialStore } from "./model";
import { go, Heading, Link } from "./shared";
import { useStore } from "./state";

const sections = [
  ["profile", "Profile"], ["preferences", "Preferences"], ["payments", "Payment methods"],
  ["purchases", "Purchases"], ["help", "Help & feedback"],
] as const;
type Section = (typeof sections)[number][0];
const paths: Record<Section | "exit" | "chevron", string> = {
  profile: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0Z",
  preferences: "M4 7h16M4 17h16M8 4v6m8 4v6",
  payments: "M3 6h18v12H3zM3 10h18M7 15h4",
  purchases: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 5h6",
  help: "M4 5h16v12h-9l-5 4v-4H4zM9 10h6m-6 3h4",
  exit: "M10 4H4v16h6m4-13 5 5-5 5m-6-5h11",
  chevron: "m9 6 6 6-6 6",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

function Profile() {
  const { data, actions, mode, notify, busy, account } = useStore();
  const original = data.profile.name === "My workspace" ? "" : data.profile.name;
  const [profileName, setProfileName] = useState(original);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = new FormData(event.currentTarget);
    const name = String(input.get("name")).trim();
    if (!name) { notify("Please add a name."); return; }
    if (await actions.saveProfile(mode === "server" ? { name } : { name, email: String(input.get("email")).trim() }))
      notify("Profile saved.");
  }
  return <form className="panel account-card" onSubmit={save}>
    <h2>Profile</h2>
    <label htmlFor="profile-name">Name</label>
    <input id="profile-name" name="name" value={profileName} onChange={event => setProfileName(event.target.value)}
      maxLength={textLimits.accountName} required aria-describedby="profile-name-limit" />
    <FieldLimit id="profile-name-limit" value={profileName} limit={textLimits.accountName} />
    <label htmlFor="profile-email">Email</label>
    <input id="profile-email" name="email" defaultValue={account?.email || data.profile.email}
      type="email" readOnly={mode === "server"} />
    {mode === "server" && <p className="small">Managed by your sign-in provider.</p>}
    {account?.registered && <div><label htmlFor="account-reference">Account ID</label><input id="account-reference" readOnly value={account.id} /><p className="small">Share this ID with the business owner for account-specific access or offers.</p></div>}
    <button className="primary account-save" disabled={busy}>Save profile</button>
  </form>;
}

function Preferences() {
  const { data, actions, notify, busy } = useStore();
  const [reducedMotion, setReducedMotion] = useState(data.profile.reducedMotion);
  return <form className="panel account-card" onSubmit={async event => {
    event.preventDefault();
    if (await actions.saveProfile({ reducedMotion })) notify("Preferences saved.");
  }}>
    <h2>Preferences</h2>
    <label className="check"><input type="checkbox" checked={reducedMotion}
      onChange={event => setReducedMotion(event.target.checked)} />Reduce motion</label>
    <button className="primary account-save" disabled={busy}>Save preferences</button>
  </form>;
}

export function Account() {
  const { actions, setData, notify, mode, account, busy } = useStore();
  const query = new URLSearchParams(location.search);
  const requested = sections.find(([key]) => key === query.get("section"))?.[0] ||
    (query.has("payment_method") ? "payments" : undefined);
  const section = requested || "profile";
  const base = "/workspace/account";
  return <section className="account-screen" data-section-open={!!requested}>
    <Heading title="Account" />
    <div className="account-screen-grid">
      <nav className="account-sections" aria-label="Account settings">
        {sections.map(([key, name]) => <Link key={key} to={`${base}?section=${key}`} aria-current={section === key ? "page" : undefined}>
          <Icon name={key} /><span>{name}</span><span className="account-chevron"><Icon name="chevron" /></span>
        </Link>)}
        {account?.adminRole && <Link to="/admin">Administration</Link>}
        {mode === "server" && <button type="button" disabled={busy} onClick={async () => {
          await actions.logout();
          go("/");
        }}><Icon name="exit" /><span>Sign out</span></button>}
      </nav>
      <div className="account-screen-content">
        {requested && <Link className="secondary account-back" to={base}>All account settings</Link>}
        {section === "profile" && <Profile />}
        {section === "preferences" && <Preferences />}
        {(section === "payments" || section === "purchases") && <AccountBilling section={section} />}
        {section === "help" && <section className="panel account-card">
          <h2>Help &amp; feedback</h2>
          <Link to="/contact">Contact support</Link>
          <Link to="/feedback">Share feedback</Link>
          <Link to="/accessibility">Accessibility</Link>
          {(account?.role === "operator" || account?.adminRole) && <Link to="/admin">Administrator workspace</Link>}
          {mode === "review" && <button className="secondary" onClick={() => {
            if (window.confirm("Reset all workspace changes on this device?")) {
              setData(initialStore());
              notify("The design workspace was reset.");
            }
          }}>Reset design workspace</button>}
        </section>}
      </div>
    </div>
  </section>;
}
