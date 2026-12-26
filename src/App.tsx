import type { DeliveryPreview } from "./ui/StudioStart";
import { Account } from "./ui/Account";
import { GuestEntry, OccasionPage, SampleCardBox, occasionLinks } from "./ui/AuditMarketing";
import { ReceivedStationery } from "./ui/EventStationery";
import { ProfileMenu } from "./ui/ProfileMenu";
import { ManagedAccounts, AccountCallback } from "./ui/ManagedAccounts";
import { CheckoutReturn } from "./ui/Billing";
import { DesignStudio } from "./ui/DesignStudio";
import { FeedbackPage } from "./ui/FeedbackPages";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { EventForm, EventWorkspace, Workspace } from "./ui/HostPages";
import {
  Contact,
  Home,
  Informational,
  Missing,
  Start,
  TableQr,
} from "./ui/PublicPages";
import { GuestPage } from "./ui/GuestPages";
import { InstagramLink, Link, Logo } from "./ui/shared";
import { StoreProvider, useStore } from "./ui/state";
import { SignIn } from "./ui/AuthPages";
import { ReauthenticationDialog } from "./ui/ReauthenticationDialog";

const Organizer = lazy(() => import("./ui/VaultOrganizer").then(module => ({ default: module.VaultOrganizer })));
const SampleRecipient = lazy(() => import("./ui/DirectCards").then(module => ({ default: module.SampleRecipient })));
const DirectSendPage = lazy(() => import("./ui/DirectCards").then(module => ({ default: module.DirectSendPage })));
const DirectRecipient = lazy(() => import("./ui/DirectCards").then(module => ({ default: module.DirectRecipient })));
const Admin = lazy(() => import("./ui/AdminPages").then(module => ({ default: module.Admin })));

function locationKey() {
  return location.pathname + location.search;
}
function Shell() {
  const [route, setRoute] = useState(locationKey);
  const { message, storageError, clearError, syncState, retrySync, notify, mode, account, ready, configuration } = useStore();
  const main = useRef<HTMLElement>(null);
  const mobileMenu = useRef<HTMLDialogElement>(null);
  const previousRoute = useRef(route);
  // Carry optional delivery fields across the studio transition in memory only.
  const delivery = useRef<DeliveryPreview | undefined>(undefined);
  useEffect(() => { delivery.current = undefined; }, [route, account?.id]);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => notify(""), 4000);
    return () => window.clearTimeout(timer);
  }, [message, notify]);
  useEffect(() => {
    const change = () => {
      mobileMenu.current?.close();
      const next = locationKey();
      if (next !== route) clearError();
      setRoute(next);
    };
    window.addEventListener("popstate", change);
    return () => window.removeEventListener("popstate", change);
  }, [route, clearError]);
  const path = route.split("?")[0].replace(/\/$/, "") || "/";
  const parts = path.split("/").filter(Boolean);
  const guest = parts[0] === "g" || parts[0] === "card";
  const workspace = parts[0] === "workspace";
  const admin = parts[0] === "admin";
  const standalone = parts[0] === "card" || path === "/card-vault" || path === "/card-vault/inbox" ||
    (path === "/workspace/vault" && (mode === "review" || (ready && !!account)));
  useEffect(() => {
    if (path === "/prototype/index.html" || path === "/host") {
      window.history.replaceState({}, "", "/workspace");
      setRoute(locationKey());
    }
  }, [path]);
  useEffect(() => {
    const updateTitle = () => {
      const h1 = main.current?.querySelector("h1");
      if (!h1?.textContent) return;
      document.title = h1.textContent + " · TheDigitalCardBox";
      observer.disconnect();
    };
    const observer = new MutationObserver(updateTitle);
    if (main.current) observer.observe(main.current, { childList: true, subtree: true });
    const timer = setTimeout(() => {
      updateTitle();
      if (previousRoute.current !== route) {
        previousRoute.current = route;
        // A changed filter updates the URL, but Back still belongs to the
        // gallery. Its layout effect restores the selected tile and scroll.
        if (history.state?.dcbTemplateGallery && history.state.gallery?.anchor) return;
        main.current?.focus({ preventScroll: true });
        if (location.hash === "#studio-templates" && path === "/cards") document.getElementById("studio-templates")?.scrollIntoView();
        else window.scrollTo({ top: 0, behavior: "instant" });
      }
    }, 0);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [route, ready, account]);
  let content;
  if (parts[0] === "card" && parts.length === 2)
    content = <DirectRecipient key={parts[1]} token={parts[1] || ""} organizer={new URLSearchParams(location.search).get("view") === "vault"} />;
  else if (path === "/card-vault") content = <Organizer key="sample" sample />;
  else if (path === "/card-vault/inbox") content = <SampleRecipient />;
  else if (path === "/workspace/vault") content = <Organizer key={account?.id ?? "review"} />;
  else if (!ready && ["/send", "/cards", "/invitations", "/save-the-dates"].includes(path))
    content = <p role="status">Opening the design studio…</p>;
  else if (path === "/send") content = <DirectSendPage key={account?.id ?? "anonymous"} initialDelivery={delivery.current} />;
  else if (parts[0] === "sent" && parts.length === 2)
    content = <DirectSendPage receiptToken={parts[1]} />;
  else if (parts[0] === "g" && parts[2] === "stationery" && parts[3])
    content = (
      <ReceivedStationery key={route} token={parts[1]} delivery={parts[3]} />
    );
  else if (guest)
    content = <GuestPage token={parts[1] || ""} step={parts[2] || "landing"} />;
  else if (path === "/auth/sign-in")
    content = (
      <SignIn
        returnTo={
          new URLSearchParams(location.search).get("next") || "/workspace"
        }
      />
    );
  else if (path === "/auth/register") content = <ManagedAccounts create />;
  else if (
    parts[0] === "auth" &&
    ["callback", "confirmed", "verify", "recover"].includes(parts[1])
  )
    content = <AccountCallback key={route} kind={parts[1]} />;
  else if (path === "/checkout/return") content = <CheckoutReturn />;
  else if (path === "/") content = <Home />;
  else if (path === "/sample-card-box") content = <SampleCardBox />;
  else if (path === "/for-guests") content = <GuestEntry />;
  else if (occasionLinks.some(([, url]) => url === path)) content = <OccasionPage path={path} />;
  else if (path === "/table-qr") content = <TableQr />;
  else if (path === "/start")
    content = configuration.billing.payToKeep && configuration.reviewSessions
      ? <EventForm startWithoutAccount />
      : <Start />;
  else if (path === "/designs")
    content = <section className="audit-section"><h1>Designs</h1>
      <nav className="audit-design-links" aria-label="Design collections">
        <Link to="/cards">Cards for every occasion</Link>
        <Link to="/invitations">Invitations</Link>
        <Link to="/save-the-dates">Save-the-dates</Link>
      </nav>
    </section>;
  else if (path === "/cards")
    content = <DesignStudio key={`cards:${account?.id ?? "anonymous"}`} kind="card" onContinue={details => { delivery.current = details; }} />;
  else if (path === "/invitations")
    content = <DesignStudio key={`invitations:${account?.id ?? "anonymous"}`} kind="invitation" />;
  else if (path === "/save-the-dates")
    content = (
      <DesignStudio
        key={`save-the-dates:${account?.id ?? "anonymous"}`}
        kind="invitation"
        variant="save-the-date"
      />
    );
  else if (path === "/workspace") content = <Workspace />;
  else if (path === "/workspace/new") content = <EventForm />;
  else if (path === "/workspace/account") content = <Account />;
  else if (parts[0] === "workspace" && parts[1] === "events" && parts[2])
    content = (
      <EventWorkspace
        key={parts[2]}
        id={parts[2]}
        tab={parts[3] || "overview"}
      />
    );
  else if (admin) content = <Admin tab={parts[1] || "overview"} />;
  else if (path === "/contact") content = <Contact />;
  else if (path === "/feedback") content = <FeedbackPage />;
  else if (
    [
      "about",
      "how-it-works",
      "cards",
      "pricing",
      "privacy",
      "terms",
      "accessibility",
    ].includes(parts[0]) &&
    parts.length === 1
  )
    content = <Informational page={parts[0]} />;
  else content = <Missing />;
  if (mode === "server" && (workspace || admin)) {
    if (!ready)
      content = (
        <div className="empty" role="status">
          <h1>Opening your workspace…</h1>
        </div>
      );
    else if (!account) content = <SignIn returnTo={route} />;
  }
  return (
    <div
      className={
        "shell " +
        (!workspace && !admin && !guest ? "public-shell " : "") +
        (path === "/" || path === "/table-qr" ? "celebration-site " : "") +
        (path === "/" ? "home-site " : "") +
        (workspace || admin ? "app-shell" : "") +
        (guest ? " guest-shell" : "")
      }
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {!standalone && (
        <header className="site-header">
          {!guest && (
            <div className="navigation-bar">
              <Link
                to="/"
                className="navigation-logo"
                aria-label="TheDigitalCardBox home"
              >
                <Logo compact />
              </Link>
              <nav className="audit-main-nav" aria-label="Main navigation">
                {[
                  ["/how-it-works", "How it works"],
                  ["/table-qr", "Event QR Boxes"],
                  ["/cards#studio-templates", "Card Templates"],
                  ["/pricing", "Pricing"],
                  ...(account ? [["/workspace", "Card boxes"]] : []),
                ].map(([to, title]) => (
                  <Link key={to} to={to} aria-current={path === to ? "page" : undefined}>{title}</Link>
                ))}
                <details className="audit-design-nav" key={route}>
                  <summary>More</summary>
                  <div className="audit-design-dropdown">
                    <Link to="/send">Send a card</Link>
                    <Link to="/for-guests">For guests</Link>
                    <Link to={account ? "/workspace/vault" : "/card-vault"}>Card Vault</Link>
                    <Link to="/cards" >Card designs</Link>
                    <Link to="/invitations">Invitations</Link>
                    <Link to="/save-the-dates">Save-the-dates</Link>
                  </div>
                </details>
              </nav>
              <button type="button" className="secondary audit-phone audit-menu-toggle"
                onClick={() => mobileMenu.current?.showModal()}>Menu</button>
              <dialog className="audit-menu" ref={mobileMenu} aria-label="Site navigation">
                <form method="dialog"><button className="secondary" autoFocus>Close menu</button></form>
                <div>
                  <Link to="/how-it-works">How it works</Link>
                  <Link to="/send">Send a card</Link>
                  <Link to="/table-qr">Event QR Boxes</Link>
                  <Link to="/cards#studio-templates">Card Templates</Link>
                  <Link to={account ? "/workspace/vault" : "/card-vault"}>Card Vault</Link>
                  <Link to="/designs">Designs</Link>
                  <Link to="/cards">Card designs</Link>
                  <Link to="/invitations">Invitations</Link>
                  <Link to="/save-the-dates">Save-the-dates</Link>
                  <Link to="/pricing">Pricing</Link>
                  <Link to="/for-guests">For guests</Link>
                  <Link to={account ? "/workspace" : "/auth/sign-in"}>{account ? "My card boxes" : "Sign in"}</Link>
                </div>
              </dialog>
              {account || (mode === "review" && (workspace || admin)) ? (
                <ProfileMenu route={route} />
              ) : (
                <div className="audit-header-actions">
                  <Link to="/auth/sign-in" className="audit-desktop">{path === "/" || path === "/table-qr" ? "Log In" : "Sign in"}</Link>
                  <Link to={path === "/" ? "/table-qr" : "/start"} className="primary">{path === "/" || path === "/table-qr" ? "Create Free Card Box" : "Create a card box"}</Link>
                </div>
              )}
            </div>
          )}
          {guest && (
            <div className="masthead">
              <Link to="/" className="wordmark">
                <Logo compact={workspace || admin || guest} />
              </Link>
            </div>
          )}
        </header>
      )}
      {parts[0] === "card" && (
        <header className="recipient-brand-bar">
          <Link to="/" className="wordmark" aria-label="TheDigitalCardBox home"><Logo compact /></Link>
        </header>
      )}
      <main id="main-content" ref={main} tabIndex={-1}>
        <div className="workspace-sync-status" role="status">
          {syncState === "retrying" && <>Reconnecting… <button type="button" className="text-link" onClick={retrySync}>Retry</button></>}
          {syncState === "offline" && "You're offline. Changes will sync when you're back online."}
        </div>
        {storageError && (
          <p className="notice" role="alert">
            {storageError}
          </p>
        )}
        <Suspense fallback={<p role="status">Loading…</p>}>{content}</Suspense>
      </main>
      <div
        className="toast-region"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {message && (
          <div className="toast" key={message}>
            {message}
            <button
              aria-label="Dismiss notification"
              onClick={() => notify("")}
            >
              ×
            </button>
          </div>
        )}
      </div>
      {!standalone && (
        <footer className="site-footer footer-redesign">
          <div className="footer-layout">
            <Link
              to="/"
              className="footer-wordmark"
              aria-label="TheDigitalCardBox home"
            >
              <Logo compact />
            </Link>
            <nav aria-label="Footer navigation">
              <div>
                <strong>Explore</strong>
                <Link to="/how-it-works">How it works</Link>
                <Link to="/pricing">Pricing</Link>
                <Link to="/about">About</Link>
              </div>
              <div>
                <strong>Support</strong>
                <Link to="/contact">Contact</Link>
                <Link to="/feedback">Feedback</Link>
                <Link to="/accessibility">Accessibility</Link>
              </div>
              <div>
                <strong>Information</strong>
                <Link to="/privacy">Privacy</Link>
                <Link to="/terms">Terms</Link>
                <InstagramLink />
              </div>
            </nav>
          </div>
          <p className="copyright">
            © {new Date().getFullYear()} TheDigitalCardBox
          </p>
        </footer>
      )}
    </div>
  );
}
export default function App() {
  return (
    <StoreProvider>
      <Shell />
      <ReauthenticationDialog />
    </StoreProvider>
  );
}
