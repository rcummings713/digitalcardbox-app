import { copy, HomeLink, InstagramLink, Link } from "./shared";
import { useStore } from "./state";

function ShareHome() {
  const { notify } = useStore();
  async function shareHome() {
    const url = location.origin + "/";
    if (!navigator.share) return copy(url, notify);
    try {
      await navigator.share({ title: "TheDigitalCardBox", url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) await copy(url, notify);
    }
  }

  return (
    <button type="button" className="footer-share" aria-label="Share TheDigitalCardBox" onClick={shareHome}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none">
        <circle cx="5" cy="12" r="3" /><circle cx="18" cy="5" r="3" /><circle cx="18" cy="19" r="3" />
        <path d="m8 11 7-5M8 13l7 5" />
      </svg>
      Share
    </button>
  );
}

function focusAboutPage() {
  // The router only resets scroll and focus when the route changes.
  if (location.pathname === "/about") {
    document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
}

export function SiteFooter() {
  return (
    <footer className="site-footer footer-redesign">
      <div className="footer-layout">
        <HomeLink className="footer-wordmark" />
        <nav aria-label="Footer navigation">
          <div>
            <strong>Explore</strong>
            <Link to="/about" onClick={focusAboutPage}>About The Digital Card Box</Link>
            <Link to="/pricing">Pricing</Link>
            <Link to="/how-it-works">How It Works</Link>
            <Link to="/cards#studio-templates">Templates</Link>
          </div>
          <div>
            <strong>Support</strong>
            <Link to="/contact">Contact</Link>
            <Link to="/feedback">Feedback</Link>
            <Link to="/accessibility">Accessibility</Link>
            <ShareHome />
          </div>
          <div>
            <strong>Information</strong>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <InstagramLink />
            <Link to="/pricing">Security &amp; Fees</Link>
          </div>
        </nav>
      </div>
      <p className="copyright">
        © {new Date().getFullYear()} TheDigitalCardBox
      </p>
    </footer>
  );
}
