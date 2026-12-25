import { designContinuation } from "../modules/design/contracts";
import { CardCarousel } from "./CardCarousel";
import { useState } from "react";
import type { FormEvent } from "react";
import { Card, Heading, Link, Notice, go, copy, QR } from "./shared";
import { ConnectedStart } from "./AuthPages";
import { HomeComparison } from "./HomeComparison";
import { useStore } from "./state";
import { AuditHome, GiftFaq, PriceRows } from "./AuditMarketing";
import { ProviderButton } from "./ProviderButton";

export const Home = AuditHome;

export function TableQr() {
  const { account, data } = useStore();
  return (
    <section className="table-guide">
      <div>
        <h1>Table QR signs</h1>
        <p>Give guests a sign they can scan to write a card.</p>
        <details className="audit-included">
          <summary>How to print your sign</summary>
          <ol>
            <li>Publish your card box.</li>
            <li>Open <strong>Invite &amp; share</strong> and choose Print a table sign.</li>
            <li>Pick a size and print it at actual size.</li>
          </ol>
        </details>
        {account && data.events.length > 0 ? (
          <details className="qr-events">
            <summary>Choose your card box</summary>
            {data.events.map(event => <Link key={event.id} to={`/workspace/events/${event.id}/share`}>{event.title}</Link>)}
          </details>
        ) : <Link className="secondary" to="/workspace">Open my card boxes</Link>}
        <Link className="primary" to="/start">Create a card box</Link>
      </div>
      <article className="table-sign table-sign-botanical"><p>June 12, 2027</p><h2>Maya &amp; Alex</h2><QR url={location.origin + "/sample-card-box"} label="QR code for the sample card box" /><p>Scan to open the sample</p></article>
    </section>
  );
}
export function Start() {
  const { notify, mode } = useStore();
  const [manual, setManual] = useState(false);
  const occasion =
    new URLSearchParams(location.search).get("occasion") || "Wedding";
  if (mode === "server") return <ConnectedStart />;
  return (
    <div className="onboarding-grid">
      <div className="onboarding-story">
        <p className="eyebrow">A new beginning</p>
        <h1>
          Let’s make
          <br />
          something
          <br />
          <em>worth keeping.</em>
        </h1>
        <p>Your people. Their words. All together.</p>
        <Card
          small
          entry={{
            name: "The people who love you",
            style: "ribbon",
            note: "For the big days, and all the little things that make them yours.",
          }}
        />
      </div>
      <section className="panel account-panel">
        <p className="eyebrow">Welcome to TheDigitalCardBox</p>
        <h2>Create your space</h2>
        <p>Start a card box for your {occasion.toLowerCase()}.</p>
        <div className="provider-list">
          {(["apple", "google", "amazon"] as const).map((provider) => (
            <ProviderButton
              key={provider}
              provider={provider}
              onClick={() =>
                notify(
                  `${provider[0].toUpperCase() + provider.slice(1)} sign-in is not connected. Choose “Continue without signing in” to review the experience.`,
                )
              }
            />
          ))}
        </div>
        <div className="or-rule">
          <span>or</span>
        </div>
        <button
          className="secondary full"
          onClick={() => setManual(!manual)}
          aria-expanded={manual}
          aria-controls="email-entry"
        >
          Continue with email
        </button>
        {manual && (
          <form
            id="email-entry"
            onSubmit={(e) => {
              e.preventDefault();
              notify(
                "Account creation is not connected. Continue without signing in below.",
              );
            }}
          >
            <label htmlFor="account-name">Your name</label>
            <input
              id="account-name"
              autoComplete="name"
              required
              maxLength={80}
            />
            <label htmlFor="account-email">Email address</label>
            <input
              id="account-email"
              type="email"
              autoComplete="email"
              required
            />
            <p className="small">
              Account connections are being prepared. No password is collected
              here.
            </p>
            <button className="secondary">Review account choice</button>
          </form>
        )}
        <div className="account-skip">
          <Link
            to={
              "/workspace/new?occasion=" +
              encodeURIComponent(occasion) +
              designContinuation(location.search)
            }
            className="primary full"
          >
            Start without an account
          </Link>
          <p className="small">
            Design workspace · No account needed. Changes stay in this browser.
          </p>
        </div>
        <p className="small">
          Read our <Link to="/privacy">privacy notice</Link> and{" "}
          <Link to="/terms">terms</Link>.
        </p>
        <Link to="/workspace" className="text-link">
          Open existing card boxes
        </Link>
      </section>
    </div>
  );
}
export function Informational({ page }: { page: string }) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [audience, setAudience] = useState("Host");
  const { mode } = useStore();

  if (page === "pricing")
    return (
      <div className="audit-reading audit-pricing">
        <Heading title="Pricing">
          <p className="audit-desktop">Invitations are free. Every card is $2.99. Hosts pay once to keep their cards.</p>
        </Heading>
        <PriceRows />
        <details className="audit-included">
          <summary>Keepsake tiers</summary>
          <p>Share a private link or print a QR sign. Read guests’ cards in your private Card Vault.</p>
          <p>Digital keepsake books cost $15 for 0–99 cards, $30 for 100–299, or $79 for 300 or more.</p>
        </details>
        <div className="audit-desktop"><GiftFaq /></div>
        <details className="audit-phone audit-included"><summary>Pricing questions</summary><GiftFaq /></details>
        <div className="audit-bottom-action"><Link className="primary" to="/start">Create a card box</Link></div>
      </div>
    );
  if (page === "how-it-works")
    return (
      <>
        <Heading title="How TheDigitalCardBox works" />
        <div className="audit-phone">
          <div className="audit-filters" role="group" aria-label="How you’re using TheDigitalCardBox">
            {["Host", "Guest", "Personal card"].map(item => (
              <button key={item} type="button" aria-pressed={audience === item} onClick={() => setAudience(item)}>{item}</button>
            ))}
          </div>
          <ol className="audit-steps">
            {(audience === "Host"
              ? ["Create your card box", "Share the private link or QR", "Read cards in your Card Vault"]
              : audience === "Guest"
                ? ["Open your host’s link", "Write a card for $2.99", "Pay and send"]
                : ["Pick a design", "Write your card", "Send it by text for $2.99"]).map(step => <li key={step}>{step}</li>)}
          </ol>
          <div className="audit-bottom-action"><Link className="primary"
            to={audience === "Host" ? "/start" : audience === "Guest" ? "/sample-card-box" : "/send"}>
            {audience === "Host" ? "Create your card box" : audience === "Guest" ? "See a sample card box" : "Send a personal card"}
          </Link></div>
        </div>
        <div className="steps-grid audit-desktop">
          <section className="panel"><h2>Host an event</h2><p>Create a card box. Share the private link or print the QR sign, then read cards in your Card Vault.</p><Link to="/start">Create a card box</Link></section>
          <section className="panel"><h2>Leave a card</h2><p>Open your host’s link, write your card and send it for $2.99. If gifts are enabled, complete any transfer in the selected payment app.</p><Link to="/sample-card-box">See a sample card box</Link></section>
          <section className="panel"><h2>Send to one person</h2><p>Design a Personal Card and send a private card link by text for $2.99.</p><Link to="/send">Send a personal card</Link></section>
        </div>
        <section className="keepsake-examples">
          <button type="button" className="secondary" aria-expanded={examplesOpen}
            onClick={() => setExamplesOpen(!examplesOpen)}>Explore card examples</button>
          {examplesOpen && <div className="example-pair"><CardCarousel /><HomeComparison /></div>}
        </section>
      </>
    );
  if (page === "about")
    return (
      <>
        <Heading title="About TheDigitalCardBox" />
        <article className="about-story">
          <p className="audit-phone">Guests scan a sign or open an invitation to leave a card. Hosts read their messages in a private Card Vault.</p>
          <p className="audit-desktop">
            TheDigitalCardBox brings the tradition of a card box to your phone.
            At a wedding, shower or graduation, guests can scan a table sign or
            open an invitation to leave a personal card. Hosts can return to
            those messages in their private Card Vault after the event.
          </p>
          <h2 className="audit-desktop">Why we built it</h2>
          <p><span className="audit-desktop">We built it so friends and family can send cards from the celebration or from afar, and hosts can find those memories in one place.</span></p>
          <p className="audit-desktop">Guests can add a note about an optional gift. Any transfer takes place in the chosen payment service.</p>
          <Link to="/sample-card-box">See what guests and hosts see</Link>
        </article>
      </>
    );
  const copyByPage: Record<string, [string, string, string[]]> = {
    privacy: [
      "Your privacy",
      "Your words deserve care.",
      [
        mode === "server"
          ? "We use separate session cookies for hosts and guests. We store card box details and sent cards to provide the service. A checkout provider handles card purchases. Gift transfers take place in the selected payment service."
          : "This design workspace stores fictional records and the changes you make in your browser’s local storage. It does not create an account, upload a photo, send a note to a server, or connect a payment service. Use fictional information while reviewing it.",
        mode === "server"
          ? "Anonymous studio drafts are saved on this device for up to seven days. Signed-in studio drafts stay in this tab until sign-out; event designs are saved to the owned card box. Unsent guest names, messages and basic design choices can stay in this browser for up to seven days. Photos and checkout details stay out of that backup. Premium card drafts are also saved privately on the server before Send. Accepted cards and retained server drafts remain stored with the card box; host removal hides a card but does not immediately erase its stored text or artwork. Clearing browser storage does not erase server records. Contact support about deletion to ask about stored records. Private photo uploads are not connected yet. Downloads remain on the device where you save them."
          : "Uploaded photos stay on this device. You can remove your card, clear your browser data, or reset the design workspace in Account settings. An exported file stays on the device where you download it.",
        "Standalone text cards save your name, email, verified mobile number, recipient details, note, consent record and purchase reference to deliver the card and handle customer support or refunds. Private receipt links expose sender details: keep them to yourself. A private recipient link shows the card, without the sender’s contact or payment details. Configured text delivery uses Twilio. These records persist until an authorized retention or deletion procedure removes them.",
        "Contact drafts open in your own email app. Nothing is sent until you choose to send it there. No advertising trackers or external GIF searches are loaded by this interface.",
      ],
    ],
    terms: [
      "Using TheDigitalCardBox",
      "A thoughtful place, used thoughtfully.",
      [
        "Share only words and images that you have permission to use. Keep payment credentials, financial documents and sensitive personal information out of notes.",
        "Send standalone cards only as personal, one-time messages to people you know and have permission to contact. A sender verification code authorizes transactional texts to that sender; it does not subscribe a recipient to marketing. Recipients can stop future card texts through the card’s opt-out control or, when supported, by replying STOP. A premium-card refund covers the platform purchase; gift money stays with the external payment service and its own refund process.",
        "External gift activity is separate from a card. A guest report or an app handoff does not verify receipt. The host checks their own payment service before marking a gift as received.",
        mode === "server"
          ? "The price and currency appear at checkout. If you need help with a card or keepsake purchase, contact support with your purchase reference. Complete optional gifts in your chosen payment service."
          : "This account-free design workspace does not process payments or purchases. Features that require connected accounts will be available after the corresponding services are implemented.",
      ],
    ],
    accessibility: [
      "Accessibility",
      "A place for everyone.",
      [
        "We are building toward WCAG 2.2 Level AA with keyboard navigation, visible focus, text alternatives, sufficient contrast, labeled controls and layouts that adapt to zoom and small screens.",
        "Cards have a readable text version. Composer GIFs stay still until you press Play. The home card has a brief opening preview; reduced-motion settings keep it still. You can also reduce motion in Account settings.",
        "If something gets in your way, email support@digitalcardbox.com with the page and what you were trying to do. Please leave out private guest or payment information.",
      ],
    ],
  };
  const content = copyByPage[page];
  const textCardTerms =
    page === "terms"
      ? content[2].filter(
          (p) =>
            p.startsWith("Send standalone cards") ||
            p.startsWith("External gift activity"),
        )
      : [];
  return (
    <>
      <Heading eyebrow={content[0]} title={content[1]} />
      <article className="panel reading-width">
        {content[2]
          .filter((p) => !textCardTerms.includes(p))
          .map((p) => (
            <p key={p}>{p}</p>
          ))}
        {textCardTerms.length > 0 && (
          <details data-accordion>
            <summary>Card texts, gift services and refunds</summary>
            {textCardTerms.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </details>
        )}
        <p>
          <Link className="legal-contact-link" to="/contact">Get in touch ↗</Link>
        </p>
      </article>
    </>
  );
}
export function Contact() {
  const { notify } = useStore();
  const [draft, setDraft] = useState<{
    to: string;
    subject: string;
    body: string;
  } | null>(null);
  function prepare(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const topic = String(f.get("topic"));
    setDraft({
      to:
        topic === "Support"
          ? "support@digitalcardbox.com"
          : "info@digitalcardbox.com",
      subject: "TheDigitalCardBox · " + topic,
      body: `${f.get("message")}\n\nFrom: ${f.get("name")}\nReply to: ${f.get("email")}`,
    });
  }
  return (
    <>
      <Heading eyebrow="A note away" title="Let’s keep in touch." />
      <div className="contact-layout">
        <section className="panel contact-form">
          <h2>Send a little hello</h2>
          <form
            aria-label="Contact form"
            onSubmit={prepare}
            onChange={() => setDraft(null)}
          >
            <div className="contact-fields">
              <div>
                <label htmlFor="contact-name">Your name</label>
                <input
                  id="contact-name"
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                />
              </div>
              <div>
                <label htmlFor="contact-email">Email address</label>
                <input
                  id="contact-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </div>
              <div className="contact-wide">
                <label htmlFor="contact-topic">What’s on your mind?</label>
                <select id="contact-topic" name="topic">
                  <option>General question</option>
                  <option>Support</option>
                  <option>Hosting</option>
                  <option>Feedback</option>
                </select>
              </div>
              <div className="contact-wide">
                <label htmlFor="contact-message">Your message</label>
                <textarea
                  id="contact-message"
                  name="message"
                  required
                  rows={3}
                  maxLength={3000}
                />
              </div>
            </div>
            <p className="small">
              Leave out passwords, payment details and private guest
              information.
            </p>
            <button className="primary">Review email draft</button>
          </form>
          {draft && (
            <div className="draft-preview">
              <h3>Your email draft</h3>
              <p>
                To: {draft.to}
                <br />
                Subject: {draft.subject}
              </p>
              <pre>{draft.body}</pre>
              <div className="buttons">
                <button
                  className="secondary"
                  onClick={() =>
                    copy(draft.subject + "\n" + draft.body, notify)
                  }
                >
                  Copy draft
                </button>
                <a
                  className="primary"
                  href={`mailto:${draft.to}?subject=${encodeURIComponent(draft.subject)}&body=${encodeURIComponent(draft.body)}`}
                >
                  Open email app
                </a>
              </div>
              <Notice>Your draft is ready. Nothing has been sent.</Notice>
            </div>
          )}
        </section>
        <aside className="panel contact-info" aria-label="Contact details">
          <h2>We’re a note away.</h2>
          <div className="contact-addresses">
            <p>
              Support
              <br />
              <a href="mailto:support@digitalcardbox.com">
                support@<wbr />digitalcardbox.com
              </a>
            </p>
            <p>
              General information
              <br />
              <a href="mailto:info@digitalcardbox.com">
                info@<wbr />digitalcardbox.com
              </a>
            </p>
          </div>
          <details data-accordion>
            <summary>Looking for an event or a gift?</summary>
            <p>
              Use the private link or QR from your host. For a gift question,
              check the service you used and contact your host through a channel
              you know.
            </p>
          </details>
        </aside>
      </div>
    </>
  );
}
export function Missing() {
  return (
    <div className="empty">
      <span className="script-accent">a little lost?</span>
      <h1>This page isn’t here.</h1>
      <p>If you’re joining an event, use the complete link from your host.</p>
      <Link to="/" className="primary">
        Back to home
      </Link>
      <button className="secondary" onClick={() => go("/workspace")}>
        My card boxes
      </button>
    </div>
  );
}
