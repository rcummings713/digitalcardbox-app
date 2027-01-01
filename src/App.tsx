import { CartCount } from "./ui/CartCount";
import type { DeliveryPreview } from "./ui/StudioStart";
import { Account } from "./ui/Account";
import { GuestEntry, OccasionPage, SampleCardBox, occasionLinks } from "./ui/AuditMarketing";
import { ReceivedStationery } from "./ui/EventStationery";
import { CelebrationHome } from "./ui/CelebrationHome";
import { MoreLinks, MoreMenu } from "./ui/MoreMenu";
import { ProfileMenu } from "./ui/ProfileMenu";
import { ManagedAccounts, AccountCallback } from "./ui/ManagedAccounts";
import { CheckoutReturn } from "./ui/Billing";
import { DesignStudio } from "./ui/DesignStudio";
import { FeedbackPage } from "./ui/FeedbackPages";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { EventForm, EventWorkspace, Workspace } from "./ui/HostPages";
import {
  Contact,
  Informational,
  Missing,
  Start,
  TableQr,
} from "./ui/PublicPages";
import { GuestPage } from "./ui/GuestPages";
import { HomeLink, Link } from "./ui/shared";
import credits from "./ui/media-credits.html?raw";
import { SiteFooter } from "./ui/SiteFooter";
import { SignProvider } from "./ui/EventQr";
import { StoreProvider, useStore } from "./ui/state";
import { SignIn } from "./ui/AuthPages";
import { ReauthenticationDialog } from "./ui/ReauthenticationDialog";

const Organizer = lazy(() => import("./ui/VaultOrganizer").then(module => ({ default: module.VaultOrganizer })));
const SampleRecipient = lazy(() => import("./ui/DirectCards").then(module => ({ default: module.SampleRecipient })));
const OrderStatus=lazy(()=>import("./ui/OrderStatus"));
const GoogleContactsCallback=lazy(()=>import("./ui/GoogleContactsCallback"));
const GuestDetails=lazy(()=>import("./ui/GuestDetails"));
const ContactsPage=lazy(()=>import("./ui/ContactsPage"));
const CorporateCards=lazy(()=>import("./ui/CorporateCards"));
const CartPage=lazy(()=>import("./ui/CartPage"));
const DirectSendPage = lazy(() => import("./ui/DirectCards").then(module => ({ default: module.DirectSendPage })));
const DirectRecipient = lazy(() => import("./ui/DirectCards").then(module => ({ default: module.DirectRecipient })));
const Admin = lazy(() => import("./ui/AdminPages").then(module => ({ default: module.Admin })));

const organizerRouteAliases: Partial<Record<string, string>> = {
  "/card-vault": "/card-boxes",
  "/card-vault/inbox": "/card-boxes/inbox",
  "/workspace/vault": "/workspace/inbox",
  "/workspace/card-boxes": "/workspace/inbox",
};

function locationKey() {
  return location.pathname + location.search;
}
type AppProps = { failedTemplateRoute?: string };

function Shell({ failedTemplateRoute }: AppProps) {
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
  const rawPath = route.split("?")[0].replace(/\/$/, "") || "/";
  const path = organizerRouteAliases[rawPath] ?? rawPath;
  const parts = path.split("/").filter(Boolean);
  const guest = parts[0] === "g" || parts[0] === "card";
  const workspace = parts[0] === "workspace";
  const admin = parts[0] === "admin";
  const standalone = parts[0]==="details" || parts[0] === "card" || path === "/card-boxes" || path === "/card-boxes/inbox";
  useLayoutEffect(() => {
    let destination;
    if (path === "/prototype/index.html" || path === "/host") destination = "/workspace";
    else if (path === "/designs" || path === "/designs.html") destination = "/cards";
    else return;
    window.history.replaceState({}, "", destination);
    setRoute(locationKey());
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
        // Let the gallery restore the selected template when returning from the editor.
        if (history.state?.dcbTemplateGallery && history.state.gallery?.anchor) return;
        main.current?.focus({ preventScroll: true });
        if (location.hash === "#studio-templates" && path === "/cards") document.getElementById("studio-templates")?.scrollIntoView();
        else window.scrollTo({ top: 0, behavior: "instant" });
      }
    }, 0);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [route, ready, account]);
  let content;
  if (failedTemplateRoute === route) {
    const url = new URL(location.href);
    url.searchParams.delete("template");
    content = (
      <section className="panel">
        <h1>We couldn’t open this template</h1>
        <p>Try again or choose another design from the gallery.</p>
        <div className="buttons">
          <button type="button" className="primary" onClick={() => location.reload()}>Try again</button>
          <a className="secondary" href={url.pathname + url.search + url.hash}>Browse templates</a>
        </div>
      </section>
    );
  } else if (parts[0] === "card" && parts.length === 2)
    content = <DirectRecipient key={parts[1]} token={parts[1] || ""} organizer={new URLSearchParams(location.search).get("view") === "vault"} />;
  else if (parts[0]==="details"&&parts.length===2) content=<GuestDetails key={parts[1]} token={parts[1]}/>;
  else if (path === "/contacts/google/callback") content=<GoogleContactsCallback/>;
  else if (path === "/card-boxes") content = <Organizer key="sample" sample />;
  else if (path === "/card-boxes/inbox") content = <SampleRecipient />;
  else if (path === "/workspace/inbox")
    content = <Workspace><Organizer key={account?.id ?? "review"} /></Workspace>;
  else if (!ready && ["/send", "/cards", "/invitations", "/save-the-dates"].includes(path))
    content = <p role="status">Opening the design studio…</p>;
  else if (path==="/corporate" && !ready) content=<p role="status">Opening corporate cards…</p>;
  else if (path==="/corporate" && configuration.bulkCart) content=<CorporateCards/>;
  else if(!ready && parts[0]==="cart")content=<p role="status">Opening your cart…</p>;
  else if (configuration.bulkCart && (parts[0] === "cart" || (path === "/send" &&
    !new URLSearchParams(location.search).has("order") &&
    new URLSearchParams(location.search).get("from") !== "thank-you")))
    content=<CartPage key={route} path={path} initialDelivery={delivery.current}/>;
  else if (path === "/send") content = <DirectSendPage key={account?.id ?? "anonymous"} initialDelivery={delivery.current} />;
  else if(parts[0]==="order"&&parts.length===2)content=<OrderStatus key={route} token={parts[1]}/>;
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
  else if (path === "/") content = <CelebrationHome />;
  else if (path === "/sample-card-box") content = <SampleCardBox />;
  else if (path === "/for-guests") content = <GuestEntry />;
  else if (occasionLinks.some(([, url]) => url === path)) content = <OccasionPage path={path} />;
  else if (path === "/table-qr") content = <TableQr />;
  else if (path === "/start")
    content = configuration.billing.payToKeep && configuration.reviewSessions
      ? <EventForm startWithoutAccount />
      : <Start />;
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
  else if (path === "/workspace/contacts") content = account ? <ContactsPage key={account.id}/> : <SignIn returnTo={route}/>;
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
  else if (path === "/media-credits" || path === "/media-credits.html") {
    // Build-time HTML shared with the static, script-free attribution page.
    content = <article className="audit-reading" dangerouslySetInnerHTML={{ __html: credits }} />;
  }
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
    content = <Informational key={parts[0]} page={parts[0]} />;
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
  const page = (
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
      <SignProvider>
        <Suspense fallback={<p role="status">Loading…</p>}>{content}</Suspense>
      </SignProvider>
    </main>
  );
  const signedIn = !!account || (mode === "review" && (workspace || admin));
  const primaryLinks = (signedIn ? [
    ["/workspace", "My Card Boxes"],
    ["/cards", "Send a Digital Card"],
  ] : [
    ["/how-it-works", "How It Works"],
    ["/table-qr", "Event QR Boxes"],
    ["/cards", "Send a Digital Card"],
    ["/pricing", "Pricing"],
  ]).map(([to, title]) => (
    <Link key={to} to={to} aria-current={path === to ||
      (to === "/workspace" && workspace && path !== "/workspace/account") ||
      (to === "/cards" && path === "/send") ? "page" : undefined}>{title}</Link>
  ));
  return (
    <div
      className={
        "shell " +
        (!workspace && !admin && !guest ? "public-shell " : "") +
        (path === "/table-qr" ? "qr-site " : "") +
        (path === "/" ? "home-site " : "") +
        (path === "/pricing" || path === "/how-it-works" ? "info-page " : "") +
        (workspace || admin ? "app-shell" : "") +
        (guest ? " guest-shell" : "")
      }
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {!standalone && (
        <header className="site-header" data-member={signedIn && !guest}>
          <div className="navigation-bar">
            <HomeLink className="navigation-logo" />
            {!guest && <>
              {configuration.bulkCart&&parts[0]!=="order"&&<CartCount route={route}/>}
              <nav className="audit-main-nav" aria-label="Main navigation">
                {primaryLinks}
                {configuration.bulkCart && <Link to="/corporate" className="corp-top" aria-current={path==="/corporate"?"page":undefined}>Corporate</Link>}
                <MoreMenu key={route} signedIn={signedIn} />
              </nav>
              {signedIn ? (
                <ProfileMenu route={route} />
              ) : (
                <div className="audit-header-actions">
                  <Link to="/auth/sign-in" className="audit-desktop">Log In</Link>
                  <Link to={path === "/" ? "/table-qr" : "/start"} className="primary">
                    <span className="audit-desktop">Create Free Card Box</span>
                    <span className="audit-phone">Create Box</span>
                  </Link>
                </div>
              )}
              <button type="button" className="secondary audit-phone audit-menu-toggle"
                aria-label="More" aria-haspopup="dialog" onClick={() => mobileMenu.current?.showModal()}>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" strokeWidth="2">
                  <path d="M3 6h18M3 12h18M3 18h18" />
                </svg>
              </button>
              <dialog className="audit-menu" ref={mobileMenu} aria-label="Site navigation">
                <form method="dialog"><button className="secondary" autoFocus>Close menu</button></form>
                <div>
                  {signedIn ? primaryLinks.slice(1) : primaryLinks}
                  <MoreLinks signedIn={signedIn} />
                  {!signedIn && <Link to="/auth/sign-in">Log In</Link>}
                </div>
              </dialog>
            </>}
          </div>
        </header>
      )}
      {page}
      {!standalone && <SiteFooter />}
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
    </div>
  );
}
export default function App(props: AppProps) {
  return (
    <StoreProvider>
      <Shell {...props} />
      <ReauthenticationDialog />
    </StoreProvider>
  );
}
