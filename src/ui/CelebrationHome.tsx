import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link } from "./shared";
import { SymbolIcon as Icon } from "./HomeArtwork";

const journeys = [
  {
    title: "Hosting an Event", icon: "qr_code_2", heading: "The Digital Card Box & QR Code",
    steps: [
      ["qr_code_2", "Create your Event Box & printable QR code", "Make a card box for your celebration. Print a QR code for reception tables and welcome signs, or share the link with an invitation."],
      ["redeem", "Guests scan to send cards + cash gifts", "Guests sign a $2.99 card on their phone and can send a gift separately through a service you’ve enabled."],
      ["inventory_2", "Keep every card in your box", "Read your guests’ notes together. Choose a keepsake book to download and print the cards they’ve agreed to share."],
    ],
  },
  {
    title: "Sending a One-Off Gift", icon: "sms", heading: "Individual SMS Ecards & Cash Gifts",
    steps: [
      ["auto_awesome", "Design a personal card", "Choose a template, add a photo and write a message. Pick the paper, seal and envelope to finish your card."],
      ["sms", "Enter their phone number", "Review the delivery details and send your $2.99 card to a US mobile number. You can include instructions for a separate cash gift."],
      ["bookmark_heart", "They open their card", "A private link in their text opens the envelope in their browser. They can turn the pages and send you a card back."],
    ],
  },
];

function CardBoxTiles({ decorative = false }: { decorative?: boolean }) {
  return <div className="box-tiles" aria-hidden={decorative || undefined}>
    {([["favorite", "Wedding", 48], ["school", "Graduation", 24], ["cake", "Birthdays", 31]] as const).map(([icon, name, count]) =>
      <div key={name}><Icon name={icon} /><b>{name}</b><span>{count} cards</span></div>)}
  </div>;
}

function Artwork() {
  const video = useRef<HTMLVideoElement>(null);
  const [show, setShow] = useState(false);
  const [playing, setPlaying] = useState(false);
  function toggle() {
    if (!show) return setShow(true);
    if (video.current?.paused) void video.current.play().catch(() => setPlaying(false));
    else video.current?.pause();
  }
  return <figure className="audit-hero-media celebration-art" aria-label="Sample wedding sign and birthday card">
    <div className="art-pair" inert={show}>
      <div className="home-sign" aria-hidden="true">
        <div className="sign-photo">
          <img src="/images/wedding-welcome-small.webp" alt="" fetchPriority="high" />
          <span><Icon name="qr_code_2" />Table QR Sign</span>
        </div>
        <div className="between"><b>Robert &amp; Sasha’s Wedding</b><small>Scan to Sign</small></div>
      </div>
      <Link to="/card-vault" className="home-vault" aria-label="Explore the sample Card Vault">
        <div className="between" aria-hidden="true"><b>Your Card Box</b><small>3 Events</small></div>
        <CardBoxTiles decorative />
      </Link>
    </div>
    <div className="phone-wrap">
      <div className="home-phone">
        <div className="phone-card" aria-hidden="true">
          <b>Happy 30th, Jordan!</b>
          <small className="green-badge">+$100 Gift via Venmo</small>
          <img src="/images/occasion-birthday.webp" alt="" />
          <strong>“Still the life of every party since 1996!”</strong>
        </div>
        <button className="audio-row audit-video-toggle" type="button" onClick={toggle}>
          <Icon name={playing ? "pause" : "play_arrow"} />{playing ? "Pause walkthrough" : "Play walkthrough"}<Icon name="graphic_eq" />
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
        <p>Whether you’re hosting a big milestone or sending love from afar, pick the flow that fits your moment.</p>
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
      <p>Bring a favorite photo back into the story. Start with a design you love and give it your own words, colors and finishing touches.</p>
      <ul className="feature-lines">
        <li><Icon name="photo_library" />Add a photo or import your Canva artwork</li>
        <li><Icon name="style" />Personalize the cover, inside note and envelope</li>
        <li><Icon name="celebration" />Choose an animation and add an optional gift</li>
      </ul>
    </div>
    <div className="studio-mini">
      <div className="between"><Link to="/cards"><Icon name="palette" />Card Studio</Link><div><small>Photos</small><small>Effects</small><small>Templates</small></div></div>
      <div className="studio-mini-grid">
        <div>
          <div className="photo-slots"><img src="/images/celebration.jpg" loading="lazy" alt="A candlelit reception" />
            <Link to="/cards"><Icon name="add_photo_alternate" />Add your own photo</Link></div>
          <Link className="audio-row" to="/cards"><Icon name="edit" />Start designing your card<Icon name="auto_awesome" /></Link>
        </div>
        <div>
          <div className="mini-tray"><b>Personalize your design</b><div>
            {["Celebration", "Birthday", "Love"].map((name, i) => <span key={name}><Icon name={["celebration", "cake", "favorite"][i]} />{name}</span>)}
          </div></div>
          <div className="mini-gift">
            <label className="between" htmlFor="example-gift">Cash Gift Example <output>${gift}</output></label>
            <input id="example-gift" type="range" min="10" max="250" step="5" value={gift} onChange={e => setGift(e.target.valueAsNumber)} />
            <div className="between" aria-hidden="true"><span>$10</span><span>$100</span><span>$250</span></div>
          </div>
        </div>
      </div>
    </div>
  </section>;
}

export function CelebrationHome({ lookup, envelope, occasions, faq }: Record<"lookup" | "envelope" | "occasions" | "faq", ReactNode>) {
  return <div className="audit-home celebration">
    <section className="celebration-hero celebration-width">
      <div>
        <h1>Every card, every milestone, kept forever—zero clutter.</h1>
        <p>Replace the physical party card box with a custom event QR code, or text a personalized card with a gift. No app needed.</p>
        <div className="celebration-actions">
          <Link className="primary" to="/table-qr"><Icon name="qr_code_2" />Start an Event Card Box</Link>
          <Link className="secondary" to="/cards">Send a One-Off Card</Link>
        </div>
        <small>Cards $2.99 · Gifts via Zelle, Venmo, PayPal or Cash App</small>
      </div>
      <Artwork />
    </section>
    <TwoWays />
    <StudioExample />
    <section className="paper-strip">
      <div className="celebration-width">
        <div className="center-copy">
          <h2>Say goodbye to the attic shoebox.</h2>
          <p>Keep every heartfelt message, photo and milestone organized in one place, always in your pocket.</p>
        </div>
        <div className="comparison-pair">
          <article>
            <small>Before</small><h3>A dusty shoebox in your attic</h3>
            <img alt="A box of paper cards and envelopes" src="/images/paper-card-box.webp" loading="lazy" />
            <ul className="feature-lines"><li><Icon name="close" />Takes up closet space and fades over time</li><li><Icon name="close" />Hard to find a specific card years later</li></ul>
          </article>
          <article>
            <small><Icon name="check_circle" />With TheDigitalCardBox</small>
            <h3>Your organized digital card box on your phone</h3>
            <Link to="/sample-card-box" className="search-sample"><Icon name="search" />See a sample card box</Link>
            <CardBoxTiles />
            <ul className="feature-lines">
              <li><Icon name="check_circle" />Keep your cards together by event</li>
              <li><Icon name="inventory_2" />Revisit private messages from your guests</li>
              <li><Icon name="menu_book" />Download a keepsake book to print</li>
            </ul>
          </article>
        </div>
      </div>
    </section>
    <section className="celebration-width celebration-end">
      <div className="trust-row">
        {[
          ["payments", "Direct Cash Gifts", "Gift money moves in the payment app you choose. Check your own account for receipt."],
          ["lock", "Private Links", "Share your event link with your guests. Your card box stays out of public directories."],
          ["redeem", "Simple Pricing", "Open a card box for free. Cards cost $2.99 each. Downloads start at $15."],
        ].map(([icon,title,text]) => <article key={title}><Icon name={icon} /><div><h3>{title}</h3><p>{text}</p></div></article>)}
      </div>
      <div className="between next-milestone">
        <div><h2>Ready for your next milestone?</h2><p>Create your free event card box or send a personalized card.</p></div>
        <Link className="primary" to="/table-qr">Create Free Card Box</Link>
      </div>
      <div className="home-resources">
        {lookup}
        <div className="audit-home-envelope">{envelope}</div>
        <details><summary>Occasions &amp; frequently asked questions</summary><nav aria-label="Occasions">{occasions}</nav>{faq}</details>
      </div>
    </section>
  </div>;
}
