import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { keepsakePriceLabel } from "../modules/billing/pricing";
import { Link } from "./shared";
import { SymbolIcon as Icon } from "./HomeArtwork";

const journeys = [
  {
    title: "Hosting an Event", icon: "qr_code_2", heading: "The Digital Card Box & QR Code",
    steps: [
      ["qr_code_2", "Create your box & QR code", "Print your QR sign or share the link on invitations."],
      ["redeem", "Guests scan to send a card", "Sign a $2.99 card. Add a gift in a separate app."],
      ["inventory_2", "Keep every card in your box", "Read notes and print a book of shareable cards."],
    ],
  },
  {
    title: "Sending a One-Off Gift", icon: "sms", heading: "Individual SMS Ecards, Email & Cash Gifts",
    steps: [
      ["auto_awesome", "Design a personal card", "Add a photo and message. Choose your paper, seal and envelope."],
      ["sms", "Choose text or email", "Review your $2.99 card and send it by email or US text. Gifts are optional."],
      ["bookmark_heart", "They open their card", "A private link opens the envelope. They can turn the pages and reply."],
    ],
  },
];

function CardBoxTiles({ decorative = false }: { decorative?: boolean }) {
  return <div className="box-tiles" aria-hidden={decorative || undefined}>
    {([["favorite", "Wedding", 48], ["school", "Graduation", 24], ["cake", "Birthdays", 31]] as const).map(([icon, name, count]) =>
      <div key={name}><Icon name={icon} /><b>{name}</b><span>{count} cards</span></div>)}
  </div>;
}

function VaultPreview() {
  return <Link to="/card-vault" className="home-vault" aria-label="Explore the sample Card Vault">
    <div className="between" aria-hidden="true"><b>Your Card Box</b><small>3 Events</small></div>
    <CardBoxTiles decorative />
  </Link>;
}

function Artwork({ paired = false }: { paired?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [show, setShow] = useState(false);
  const [playing, setPlaying] = useState(false);
  function toggle() {
    if (!show) return setShow(true);
    if (video.current?.paused) void video.current.play().catch(() => setPlaying(false));
    else video.current?.pause();
  }
  return <figure className="celebration-art" aria-label="Sample wedding sign and birthday card">
    <div className="art-pair" inert={show}>
      <div className="home-sign" aria-hidden="true">
        <div className="sign-photo">
          <img src="/images/wedding-welcome-small.webp" alt="" fetchPriority="high" />
          <span><Icon name="qr_code_2" />Table QR Sign</span>
        </div>
        <div className="between"><b>Robert &amp; Sasha’s Wedding</b><small>Scan to Sign</small></div>
      </div>
      {!paired && <VaultPreview />}
    </div>
    <div className="phone-wrap">
      <div className="home-phone">
        <div className="phone-card" aria-hidden="true">
          <b>Happy 30th, Jordan!</b>
          <small className="green-badge">+$100 Gift via Venmo</small>
          <img src="/images/occasion-birthday.webp" alt="" />
          <strong>“Still the life of every party since 1996!”</strong>
        </div>
        <button className="audio-row walkthrough-toggle" type="button" aria-label={playing ? "Pause walkthrough" : "Play walkthrough"} onClick={toggle}>
          <Icon name={playing ? "pause" : "play_arrow"} /><span>{playing ? "Pause" : "Play"}<span className="wide-caption"> walkthrough</span></span><Icon name="graphic_eq" />
        </button>
      </div>
    </div>
    {show && <video ref={video} muted playsInline autoPlay loop
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      aria-label="A guest scans the welcome sign to open a wedding card box" src="/images/wedding-walkthrough.mp4" />}
  </figure>;
}

function TwoWays() {
  const [index, select] = useState(0);
  const active = journeys[index];
  return <section id="two-ways" className="paper-strip">
    <div className="celebration-width">
      <div className="center-copy">
        <h2>Two Ways to Celebrate</h2>
        <p>Host a celebration or send a card from afar.</p>
        <div className="switch-pill" role="tablist" aria-label="Celebration modes">
          {journeys.map(({ title, icon }, i) =>
            <button type="button" key={title} role="tab" aria-selected={index === i} tabIndex={index === i ? 0 : -1}
              id={"path-" + i} aria-controls="celebration-steps" onClick={() => select(i)}
              onKeyDown={event => {
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                event.preventDefault();
                const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
                select(next);
                document.getElementById("path-" + next)?.focus();
              }}><Icon name={icon} />{title}</button>)}
        </div>
      </div>
      <div role="tabpanel" id="celebration-steps" aria-labelledby={"path-" + index}>
        <b>{active.heading}</b>
        <div className="step-panels">{active.steps.map(([icon, title, text], i) =>
          <article key={icon}><Icon name={icon} /><h3>{i + 1}. {title}</h3><p>{text}</p></article>)}</div>
      </div>
    </div>
  </section>;
}

function StudioExample() {
  const [gift, setGift] = useState(75);
  return <section className="studio-example celebration-width">
    <div>
      <h2>Make every card feel unmistakably yours.</h2>
      <p>Start with a favorite photo. Add your words, colors and finishing touches.</p>
      <ul className="feature-lines">
        <li><Icon name="photo_library" />Upload a photo or Canva design</li>
        <li><Icon name="style" />Style the cover, note and envelope</li>
        <li><Icon name="celebration" />Add an animation or a gift</li>
      </ul>
    </div>
    <div className="studio-mini">
      <div className="between"><Link to="/cards"><Icon name="palette" />Card Studio</Link><div><small>Photos</small><small>Effects</small><small>Templates</small></div></div>
      <div className="studio-mini-grid">
        <div>
          <div className="photo-slots"><img src="/images/celebration.jpg" loading="lazy" alt="A candlelit reception" />
            <Link to="/cards" aria-label="Add your own photo"><Icon name="add_photo_alternate" /><span className="wide-caption">Add your own photo</span></Link></div>
          <Link className="audio-row" to="/cards"><Icon name="edit" />Design<span className="wide-caption">your card</span></Link>
        </div>
        <div>
          <div className="mini-tray"><b>Personalize</b><div>
            {["Celebration", "Birthday", "Love"].map((name, i) => <span key={name}><Icon name={["celebration", "cake", "favorite"][i]} />{name}</span>)}
          </div></div>
          <div className="mini-gift">
            <label className="between" htmlFor="example-gift">Gift <output>${gift}</output></label>
            <input id="example-gift" type="range" min="10" max="250" step="5" value={gift} onChange={e => setGift(e.target.valueAsNumber)} />
            <div className="between" aria-hidden="true"><span>$10</span><span>$100</span><span>$250</span></div>
          </div>
        </div>
      </div>
    </div>
  </section>;
}

function Introduction() {
  const layout = document.documentElement.dataset.layout;
  const guide = layout === "guide";
  const paired = layout === "paired";
  const hero = <section className="celebration-hero celebration-width">
      <div className="hero-copy">
        <h1>Every card, every<br /> milestone, kept<br /> forever—zero clutter.</h1>
        <p>Collect cards with an event QR code or send a $2.99 card by text or email. No app needed.</p>
        <div className="celebration-actions">
          <Link className="primary" to="/table-qr" aria-label="Start an Event Card Box"><Icon name="qr_code_2" /><span><span className="wide-caption">Start an </span>Event <span className="wide-caption">Card </span>Box</span></Link>
          <Link className="secondary" to="/cards" aria-label="Send a One-Off Card"><span><span className="wide-caption">Send a </span>One‑Off Card</span></Link>
        </div>
      </div>
      {paired && <VaultPreview />}
      {!guide && <Artwork paired={paired} />}
    </section>;
  if (guide) return <>
    <div className="guide-intro celebration-width">{hero}<TwoWays /></div>
    <div className="guide-samples celebration-width"><Artwork /></div>
  </>;
  return <>{hero}<TwoWays /></>;
}

export function CelebrationHome({ lookup, envelope, occasions, faq }: Record<"lookup" | "envelope" | "occasions" | "faq", ReactNode>) {
  return <div className="audit-home celebration">
    <Introduction />
    <StudioExample />
    <section className="paper-strip">
      <div className="celebration-width">
        <div className="center-copy">
          <h2>Say goodbye to the attic shoebox.</h2>
          <p>Keep your messages and photos together, right in your pocket.</p>
        </div>
        <div className="comparison-pair">
          <article>
            <small>Before</small><h3>A dusty shoebox in your attic</h3>
            <img alt="A box of paper cards and envelopes" src="/images/paper-card-box.webp" loading="lazy" />
            <ul className="feature-lines"><li><Icon name="close" />Takes up space and fades over time</li><li><Icon name="close" />Hard to find a card years later</li></ul>
          </article>
          <article>
            <small><Icon name="check_circle" />With TheDigitalCardBox</small>
            <h3>Your organized digital card box on your phone</h3>
            <Link to="/sample-card-box" className="search-sample" aria-label="See a sample card box"><Icon name="search" /><span><span className="wide-caption">See a </span>sample card box</span></Link>
            <CardBoxTiles />
            <ul className="feature-lines">
              <li><Icon name="check_circle" />Group cards by event</li>
              <li><Icon name="inventory_2" />Revisit private messages</li>
              <li><Icon name="menu_book" />Print a keepsake book</li>
            </ul>
          </article>
        </div>
      </div>
    </section>
    <section className="celebration-width celebration-end">
      <div className="trust-row">
        {[
          ["payments", "Direct Cash Gifts", "Use Zelle, Venmo, PayPal or Cash App. Check your app for receipt."],
          ["lock", "Private Links", "Only people with your link can visit your event."],
          ["redeem", "Simple Pricing", "Free card box. Cards cost $2.99. Keepsake book " + keepsakePriceLabel + "."],
        ].map(([icon,title,text]) => <article key={title}><Icon name={icon} /><div><h3>{title}</h3><p>{text}</p></div></article>)}
      </div>
      <div className="between next-milestone">
        <div><h2>Ready for your next milestone?</h2><p>Create a free box or send a card.</p></div>
        <Link className="primary" to="/table-qr">Create Free Card Box</Link>
      </div>
      <div className="home-resources">
        <details>
          <summary>Open a card box with a link or code</summary>
          {lookup}
        </details>
        <div className="audit-home-envelope">{envelope}</div>
        <details>
          <summary>Occasions &amp; FAQs</summary>
          <nav aria-label="Occasions">{occasions}</nav>{faq}
        </details>
      </div>
    </section>
  </div>;
}
