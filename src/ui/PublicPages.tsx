import { keepsakePriceLabel } from "../modules/billing/pricing";
import { designContinuation } from "../modules/design/contracts";
import { useState } from "react";
import type { FormEvent } from "react";
import { Card, Heading, Link, Notice, go, copy, QR } from "./shared";
import { ConnectedStart } from "./AuthPages";
import { HomeComparison } from "./HomeComparison";
import { useStore } from "./state";
import { AuditHome, CardExamples, GiftFaq, PriceRows } from "./AuditMarketing";
import { ProviderButton } from "./ProviderButton";
import { TermsOfService } from "./TermsOfService";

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
  const { mode, configuration } = useStore();

  if (page === "terms") return <TermsOfService />;

  if (page === "pricing")
    return (
      <div className="audit-reading audit-pricing">
        <Heading title="Pricing">
          <p className="audit-desktop">Invitations are free. Every card is $2.99. Hosts pay once to keep their cards.</p>
        </Heading>
        <PriceRows />
        <details className="audit-included">
          <summary>What does the keepsake include?</summary>
          <p>Share a private link or print a QR sign. Read guests’ cards in your private Card Vault.</p>
          <p>After cards close, pay {keepsakePriceLabel} once to download your cards and both digital book layouts. The price is the same for any number of cards.</p>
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
                : ["Pick a design", "Write your card", "Send it by email or text for $2.99"]).map(step => <li key={step}>{step}</li>)}
          </ol>
          <div className="audit-bottom-action"><Link className="primary"
            to={audience === "Host" ? "/start" : audience === "Guest" ? "/sample-card-box" : "/send"}>
            {audience === "Host" ? "Create your card box" : audience === "Guest" ? "See a sample card box" : "Send a personal card"}
          </Link></div>
        </div>
        <div className="steps-grid audit-desktop">
          <section className="panel"><h2>Host an event</h2><p>Create a card box. Share the private link or print the QR sign, then read cards in your Card Vault.</p><Link to="/start">Create a card box</Link></section>
          <section className="panel"><h2>Leave a card</h2><p>Open your host’s link, write your card and send it for $2.99. If gifts are enabled, complete any transfer in the selected payment app.</p><Link to="/sample-card-box">See a sample card box</Link></section>
          <section className="panel"><h2>Send to one person</h2><p>Design a Personal Card and send a private card link by email or text for $2.99.</p><Link to="/send">Send a personal card</Link></section>
        </div>
        <section className="keepsake-examples">
          <button type="button" className="secondary" aria-expanded={examplesOpen}
            onClick={() => setExamplesOpen(!examplesOpen)}>Explore card examples</button>
          {examplesOpen && <><CardExamples /><HomeComparison /></>}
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
          ? [
              "Anonymous studio designs in your draft gallery are saved in this browser. You can remove them from the gallery or clear your browser storage.",
              configuration.compositionDrafts
                ? "Signed-in studio drafts are saved privately to your account. You can reopen them on another device or remove them from your draft gallery."
                : "Signed-in studio drafts stay in this tab until sign-out.",
              "Event designs are saved to the owned card box. The guest form backup can keep unsent names, messages and basic design choices for up to seven days and excludes checkout details and photo files. Premium card drafts are saved privately before Send.",
              configuration.studioUploads
                ? "Uploaded photos are kept in private storage. Unclaimed uploads are removed after the studio session expires. Saved photos follow the access rules of the card or invitation they belong to."
                : "Private photo uploads are currently unavailable.",
              "Host removal hides a card without immediately erasing its stored text or artwork. Contact support to ask about deletion of server records. Downloads remain on the device where you save them.",
            ].join(" ")
          : "Uploaded photos stay on this device. You can remove your card, clear your browser data, or reset the design workspace in Account settings. An exported file stays on the device where you download it.",
        "Personal Cards save your name, email, verified email address or mobile number, recipient details, note, consent record and purchase reference to deliver the card and handle customer support or refunds. Private receipt links expose sender details: keep them to yourself. A private recipient link shows the card, without the sender’s contact or payment details. Configured email delivery uses Resend and text delivery uses Twilio. These records persist until an authorized retention or deletion procedure removes them.",
        "Contact drafts open in your own email app. Nothing is sent until you choose to send it there. No advertising trackers or external GIF searches are loaded by this interface.",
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
  return (
    <>
      <Heading eyebrow={content[0]} title={content[1]} />
      <article className="panel reading-width">
        {content[2].map((p) => (
          <p key={p}>{p}</p>
        ))}
        <p>
          <Link to="/contact" className="legal-contact-link">Get in touch ↗</Link>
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
