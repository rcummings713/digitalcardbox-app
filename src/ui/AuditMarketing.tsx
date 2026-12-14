import { useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { createDesign } from "../modules/design/contracts";
import { CardCarousel } from "./CardCarousel";
import { DesignCanvas } from "./DesignEditor";
import { HomeComparison } from "./HomeComparison";
import { useReducedMotion } from "./KeepsakeCard";
import { go, Link } from "./shared";

const primaryCopy = {
  full: "Guests scan a QR code at the table, write a card and can add a gift. Read their cards together in your private Card Vault.",
  short: "Guests scan, write and send. Keep their cards in one private place.",
};

const questions = [
  ["Do guests need an app or account?", "Guests open your card box and write their cards in the browser."],
  ["Who pays?", "Guests and Personal Card senders pay $2.99 per card. Invitations and save-the-dates are free to send. Hosts pay once to download their cards."],
  ["How do gifts work?", "If your host enables gifts, you complete the transfer in the selected app. TheDigitalCardBox never holds gift money. Hosts check receipt in their own app."],
  ["Is my card box private?", "Your card box is never listed in a public directory. Share your link with the people you want to invite."],
  ["Can I use it without a QR code?", "Yes. The private link opens the same card box as the QR code."],
  ["How long can guests send cards?", "Dated card boxes accept cards through 90 days after the event. Wedding gifts can stay open for up to 12 months when enabled."],
  ["What is a keepsake book?", "It’s a digital album of cards their senders agreed to include. Choose Editorial or Collage."],
  ["Can I print the cards?", "You can print a downloaded keepsake book from your browser."],
] as const;

const steps = [
  ["Create your card box", "Choose an occasion and a design."],
  ["Share your link or QR", "Send a free invitation or put a sign on the table."],
  ["Keep their cards", "Read them in your private Card Vault."],
] as const;

export const occasionLinks = [
  ["Wedding", "/wedding-card-box", "flowers"],
  ["Bridal shower", "/bridal-shower-card-box", "flowers"],
  ["Baby shower", "/baby-shower-cards", "tea"],
  ["Graduation", "/graduation-cards", "celebration"],
  ["Birthday", "/birthday-cards", "celebration"],
  ["Sweet 16 & quinceañera", "/milestone-birthday-cards", "celebration"],
  ["Retirement", "/retirement-cards", "tea"],
  ["Celebration of life", "/sympathy-cards", "flowers"],
] as const;

function ResponsiveCopy({ full, short }: { full: string; short: string }) {
  return <><span className="audit-desktop">{full}</span><span className="audit-phone">{short}</span></>;
}

export function GiftFaq({ all = false }: { all?: boolean }) {
  return (
    <section className="audit-faq" id={all ? "gift-faq" : undefined}>
      <h2>Frequently asked questions</h2>
      {(all ? questions : questions.slice(0, 3)).map(([question, answer]) => (
        <details key={question}><summary>{question}</summary><p>{answer}</p></details>
      ))}
    </section>
  );
}

export function PriceRows() {
  return (
    <dl className="audit-price-rows">
      <div><dt>Invitations and save-the-dates</dt><dd>Free to send</dd></div>
      <div><dt><ResponsiveCopy full="Guest and Personal Cards" short="Guest and Personal Cards" /></dt><dd>$2.99 each</dd></div>
      <div><dt><ResponsiveCopy full="Card box and private Card Vault" short="Private card box" /></dt><dd>Free to open</dd></div>
      <div><dt><ResponsiveCopy full="Download cards and keepsake book" short="Downloads and keepsake" /></dt><dd>$15 / $30 / $79</dd></div>
    </dl>
  );
}

function GuestLinkForm() {
  const [error, setError] = useState("");
  function open(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const entry = String(new FormData(e.currentTarget).get("invitation")).trim();
    try {
      const value = /^[a-zA-Z0-9_-]{6,100}$/.test(entry) ? "/g/" + entry : entry;
      const url = new URL(value, location.origin);
      if (url.origin !== location.origin || !/^\/g\/[a-zA-Z0-9_-]{6,100}\/?$/.test(url.pathname))
        throw new Error();
      go(url.pathname);
    } catch {
      setError("Enter a card box link from this site or its invitation code.");
    }
  }
  return (
    <form className="audit-invitation-form" onSubmit={open}>
      <label htmlFor="audit-invitation">Have a card box link or code?</label>
      <div><input id="audit-invitation" name="invitation" autoComplete="off" required />
        <button className="secondary">Open</button></div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

function HeroMedia() {
  const reduced = useReducedMotion();
  const media = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  function toggle() {
    if (!showVideo) {
      setShowVideo(true);
      return;
    }
    if (media.current?.paused) void media.current.play().catch(() => {});
    else media.current?.pause();
  }
  return (
    <figure className="audit-hero-media">
      <img src="/images/wedding-welcome.webp"
        srcSet="/images/wedding-welcome-small.webp 600w, /images/wedding-welcome.webp 1120w"
        sizes="(max-width: 767px) 100vw, 52vw"
        width="1120" height="747" fetchPriority="high"
        alt="A wedding guest scanning a card box sign" />
      <div className="audit-hero-card" aria-hidden="true" inert>
        <DesignCanvas value={createDesign("card", "Wedding", "studio-rosewater-v1")} />
      </div>
      {showVideo && <video ref={media} muted playsInline autoPlay={!reduced} loop
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        aria-label="A guest scans the welcome sign to open a wedding card box">
        <source src="/images/wedding-walkthrough.mp4" type="video/mp4" />
      </video>}
      <button className="secondary audit-video-toggle" type="button" onClick={toggle}>
        {playing ? "Pause walkthrough" : "Play walkthrough"}
      </button>
    </figure>
  );
}

function Section({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"audit-section " + className}>{children}</section>;
}

export function AuditHome() {
  return (
    <div className="audit-home">
      <section className="audit-hero">
        <div className="audit-hero-copy">
          <p className="eyebrow"><ResponsiveCopy full="Digital card box for weddings, showers and graduations" short="Digital card boxes" /></p>
          <h1>The card box, reimagined for your phone.</h1>
          <p className="audit-lead"><ResponsiveCopy {...primaryCopy} /></p>
          <div className="audit-hero-actions">
            <Link className="primary audit-desktop" to="/start">Create your card box</Link>
            <Link className="secondary" to="/sample-card-box">See a sample card box</Link>
          </div>
          <div className="audit-desktop"><GuestLinkForm /></div>
          <p className="audit-desktop">No app for guests · Private link · Yours to keep</p>
        </div>
        <HeroMedia />
      </section>
      <Section>
        <h2>Three steps. No envelopes.</h2>
        <ol className="audit-steps">
          {steps.map(([title, description]) => <li key={title}><strong>{title}</strong><p>{description}</p></li>)}
        </ol>
      </Section>
      <Section className="audit-desktop">
        <h2>Gifts go straight to them.</h2>
        <p>Guests can choose Venmo, PayPal, Cash App or Zelle when you enable a service. Gift money moves in their app. You check receipt in yours.</p>
        <a href="#gift-faq">Read the gift FAQ</a>
      </Section>
      <Section className="audit-desktop">
        <h2>From a shoebox of envelopes to every word, kept.</h2>
        <HomeComparison />
      </Section>
      <Section>
        <h2>Open a card</h2>
        <CardCarousel />
      </Section>
      <Section className="audit-desktop">
        <h2>Find your occasion</h2>
        <div className="audit-occasions">
          {occasionLinks.map(([title, to, image]) => (
            <Link key={to} to={to}><img loading="lazy" src={`/images/${image}.jpg`} alt="" width="300" height="160" />{title}</Link>
          ))}
        </div>
      </Section>
      <Section className="audit-desktop">
        <h2>Read them again in your Card Vault.</h2>
        <p>Bring the cards guests chose to share into an Editorial or Collage keepsake book. Albums are $15, $30 or $79 based on your card count.</p>
        <Link to="/sample-card-box" className="secondary">Explore the sample vault</Link>
      </Section>
      <Section className="audit-desktop">
        <h2>Personal Cards</h2>
        <p>One card, for one person, delivered by text. $2.99.</p>
        <Link className="secondary" to="/send">Send a personal card</Link>
      </Section>
      <Section>
        <h2>Simple pricing</h2>
        <PriceRows />
        <Link to="/pricing">See full pricing</Link>
      </Section>
      <Section><GiftFaq all /></Section>
      <Section className="audit-closing audit-desktop">
        <h2>Ready when your guests are.</h2>
        <Link className="secondary" to="/start">Create your card box</Link>
      </Section>
      <div className="audit-bottom-action audit-phone"><Link className="primary" to="/start">Create your card box</Link></div>
    </div>
  );
}

export function GuestEntry() {
  return <section className="audit-section audit-reading"><h1>Open your card box</h1><GuestLinkForm />
    <p>Use the invite your host shared with you.</p>
    <Link to="/sample-card-box">See a sample card box</Link></section>;
}

const sampleMessages = [
  ["Jordan", "Here’s to slow Sunday mornings and a lifetime of shared adventures."],
  ["Anika", "May your home always have a seat for friends and something warm on the stove."],
  ["Sam", "Watching the two of you make each other laugh was my favorite part of today."],
  ["Riley", "Wishing you long walks, good books and many dance floors together."],
  ["Mina", "Every little detail felt like the two of you. Thank you for sharing this day."],
  ["Lee", "May the years bring more reasons to celebrate than you can count."],
  ["Taylor", "I hope you still make each other laugh like this when you’re eighty."],
  ["Avery", "I’m so happy to be part of your story. Congratulations to you both."],
  ["Chris", "To building a life full of good surprises and familiar comforts."],
  ["Morgan", "What a beautiful start. I’ll remember this evening for a long time."],
  ["Cameron", "All my love for the road ahead, wherever it takes you."],
  ["Priya", "Cheers to the two of you and the life you’re choosing together."],
];
export function SampleCardBox() {
  const [vault, setVault] = useState(false);
  return (
    <section className="audit-section audit-reading">
      <p className="eyebrow">Sample card box</p>
      <h1>Maya &amp; Alex</h1><p>June 12, 2027</p>
      <div className="audit-filters" role="group" aria-label="Sample view">
        <button type="button" aria-pressed={!vault} onClick={() => setVault(false)}>Guest view</button>
        <button type="button" aria-pressed={vault} onClick={() => setVault(true)}>Card Vault</button>
      </div>
      {vault ? (
        <div className="audit-steps">{sampleMessages.map(([name, note]) =>
          <article key={name}><h2>From {name}</h2><p>{note}</p></article>)}</div>
      ) : <>
        <p>We’re so glad you’re here. Leave a few words for us to read after the wedding.</p>
        <p>Cards are $2.99 each. No account needed.</p>
        <Link to="/send" className="secondary">Browse card designs</Link>
      </>}
    </section>
  );
}

export function OccasionPage({ path }: { path: string }) {
  const occasion = occasionLinks.find(([, to]) => to === path);
  if (!occasion) return null;
  const [title, , image] = occasion;
  const eventType = title === "Celebration of life" ? "Wake / Celebration of Life"
    : title === "Sweet 16 & quinceañera" ? "Sweet 16" : title;
  return (
    <div className="audit-reading">
      <section className="audit-hero">
        <div className="audit-hero-copy"><h1>{title} cards and card boxes</h1>
          <p>Give everyone one place to send their words. Share a private link or print a QR sign.</p>
          <Link className="primary" to={`/start?occasion=${encodeURIComponent(eventType)}`}>Create a card box</Link>
          <Link className="secondary" to="/sample-card-box">See a sample card box</Link>
        </div>
        <img src={`/images/${image}.jpg`} alt="" loading="eager" width="600" height="400" />
      </section>
      <Section><h2>How a card box works</h2>
        <ol>{steps.map(([step]) => <li key={step}>{step}</li>)}</ol>
        <Link to="/invitations">Explore free invitation designs</Link>
      </Section>
      <GiftFaq />
    </div>
  );
}
