import { useRef, useState } from "react";
import { Link } from "./shared";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { StudioExample } from "./HomeShowcase";

const journeys = [
  {
    title: "Hosting an Event", icon: "qr_code_2", heading: "The Digital Card Box & QR Code",
    steps: [
      ["qr_code_2", "Create your Event Box & printable QR code", "Spin up a custom Event Box in seconds and download a printable QR code for reception tables, welcome signs, or e-invites."],
      ["redeem", "Guests scan to open your event", "Guests point their phone camera at your QR sign to open your event link."],
      ["inventory_2", "Keep your cards in your digital card box", "Find your photos, notes, and cards together in your private card box."],
      ["auto_awesome", "Guests personalize a card", "They choose a design, write a note and add a favorite photo for you."],
      ["payments", "Add an optional gift", "Guests can use a payment service you enabled. They check the recipient and send the gift separately in that app."],
    ],
  },
  {
    title: "Send a Digital Card", icon: "sms", heading: "How to Send a Digital Card",
    steps: [
      ["auto_awesome", "Choose a design and quantity", "Buy one card per recipient. Apply a promotion code before payment."],
      ["sms", "Personalize and send", "Add a message and recipients. Review each card and confirm delivery by email or available US text."],
      ["bookmark_heart", "They open their card", "A private link opens the envelope. They can turn the pages and reply."],
    ],
  },
];

function CardBoxTiles({ compact = false }: { compact?: boolean }) {
  return <div className="box-tiles" aria-hidden="true">
    {([["favorite", "Wedding", "Wed", 48], ["school", "Graduation", "Grad", 24], ["cake", "Birthdays", "Bday", 31]] as const).map(([icon, name, short, count]) =>
      <div key={name}><Icon name={icon} /><b>{compact ? <><span className="tile-full">{name}</span><span className="tile-brief">{short}</span></> : name}</b>
        <span>{count}{compact ? <span className="tile-full"> cards</span> : " cards"}</span></div>)}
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
          <img src="/images/home-wedding.webp" srcSet="/images/home-wedding@2x.webp 2x"
            width="240" height="162" alt="" fetchPriority="high" />
          <span><Icon name="qr_code_2" />Table QR Sign</span>
        </div>
        <div className="between"><b>Maya &amp; Leo’s<br /> Wedding</b><small>Scan to<br /> Sign</small></div>
      </div>
      <Link to="/card-boxes" className="home-vault" aria-label="Explore the sample Digital Card Box">
        <div className="between" aria-hidden="true"><b><span className="tile-full">Your Digital </span>Card Box</b><small>3 Events</small></div>
        <CardBoxTiles compact />
      </Link>
    </div>
    <div className="phone-wrap">
      <div className="home-phone">
        <div className="phone-card" aria-hidden="true">
          <b>Happy 30th, Jordan!</b>
          <small className="green-badge"><Icon name="payments" /> $100 Cash Gift</small>
          <img src="/images/home-birthday.webp" srcSet="/images/home-birthday@2x.webp 2x"
            width="220" height="168" alt="" />
          <strong>“Still the life of every<br /> party since 1996!”</strong>
        </div>
        <button className="audit-video-toggle" type="button" title="Birthday card walkthrough" onClick={toggle}>
          <Icon name={playing ? "pause" : "play_arrow"} /><span>{playing ? "Pause" : "Play"} walkthrough</span>
        </button>
      </div>
    </div>
    {show && <video ref={video} muted playsInline autoPlay loop
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      aria-label="Jordan’s birthday walkthrough. Scan the party sign, choose a card, write a note, optionally send a gift separately and open the card box." src="/images/birthday-walkthrough.mp4" />}
  </figure>;
}

function TwoWays() {
  const [index, select] = useState(0);
  const active = journeys[index];
  const [step, setStep] = useState(0);
  const labels = ["QR Sign", "Scan", "Card Box", "Card", "Gift"];
  const photos = [
    { src: "/images/home-wedding.webp", srcSet: "/images/home-wedding@2x.webp 2x", alt: "" },
    {
      className: "scan-preview", src: "/images/home-scan-branded.webp", width: 1440, height: 793,
      alt: "Paul and Sasha’s wedding sign and a guest’s phone show the same TheDigitalCardBox logo and QR code",
    },
    {
      className: "generator-preview", src: "/images/home-event-qr.webp", width: 2040, height: 1068,
      alt: "Event QR Code Generator showing Maya and Leo’s wedding details beside their sample QR sign",
    },
    { className: "example-preview", src: "/images/hosting-card.png", alt: "Your card. Jennifer’s wedding message for Robert and Sasha." },
    { className: "example-preview", src: "/images/hosting-gift.png", alt: "An optional gift. Review the intended $50 and check the recipient in your payment app." },
  ];
  return <section id="two-ways" className="paper-strip">
    <div className="celebration-width">
      <div className="center-copy">
        <h2>Two Ways to Celebrate</h2>
        <p>Whether you’re hosting a big milestone or sending love from afar, pick the flow that fits your moment.</p>
        <div className="home-tabs" role="tablist" aria-label="Celebration modes">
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
        {index === 0 && <div className="step-picker" role="group" aria-label="Hosting steps">
          {labels.map((label, i) => <button type="button" key={label} aria-pressed={step === i}
            onClick={() => setStep(i)}>{i + 1}. {label}</button>)}
        </div>}
        <div className="step-panels" data-guided={index === 0} aria-live="polite">{active.steps.map(([icon, title, text], i) =>
          <article key={icon} data-active={step === i}>
            {index === 0 && <div className="step-photo">
              <img {...photos[i]} loading="lazy" />
              <span>Step {i + 1} of {labels.length}</span>
            </div>}
            <Icon name={icon} /><h3>{i + 1}. {title}</h3><p>{text}</p>
          </article>)}</div>
        {index === 0 && <div className="step-paging">
          <button type="button" onClick={() => setStep((step + labels.length - 1) % labels.length)}>‹ Prev</button>
          <span aria-hidden="true">{labels.map((label, i) => <i key={label} data-active={step === i} />)}</span>
          <button type="button" onClick={() => setStep((step + 1) % labels.length)}>Next ›</button>
        </div>}
      </div>
    </div>
  </section>;
}

function KeepsakeComparison() {
  return <section className="home-comparison" aria-labelledby="keepsakes-title">
    <div className="center-copy">
      <h2 id="keepsakes-title">Say goodbye to the attic shoebox.</h2>
      <p>Keep every heartfelt message, photo, and milestone organized in one searchable place—always in your pocket.</p>
    </div>
    <div className="comparison-pair">
      <article>
        <small><Icon name="inventory_2" />Before</small>
        <h3>A dusty shoebox in your attic</h3>
        <img src="/images/home-shoebox.webp" srcSet="/images/home-shoebox@2x.webp 2x"
          width="507" height="204" alt="A worn cardboard box full of old cards and letters" loading="lazy" />
        <ul>
          <li><Icon name="close" />Takes up closet space and fades over time</li>
          <li><Icon name="close" />Impossible to find a specific card years later</li>
        </ul>
      </article>
      <article>
        <small><Icon name="check_circle" />With TheDigitalCardBox</small>
        <h3>Your digital card box on your phone</h3>
        <Link to="/card-boxes" className="vault-example" aria-label="Search the sample Digital Card Box">
          <span><Icon name="search" />Search “Wedding”, “Aunt Elena”, or “2026”...</span>
          <CardBoxTiles />
        </Link>
        <ul>
          <li><Icon name="check_circle" /><span><b>Zero storage space</b> — keep your cards online</span></li>
          <li><Icon name="search" /><span><b>Instant search by event,</b> sender, or year</span></li>
          <li><Icon name="menu_book" /><span><b>Downloadable keepsake books</b> to print anytime</span></li>
        </ul>
      </article>
    </div>
  </section>;
}

export function CelebrationHome() {
  return <div className="audit-home celebration home-board">
    <section className="celebration-hero">
      <div className="home-intro">
        <h1>Every card, every<br /> milestone, kept<br /> forever—zero clutter.</h1>
        <p>Replace the physical party card box with a custom event QR code, or send a digital card with an optional gift. No apps to download.</p>
        <div className="celebration-actions">
          <Link className="primary" to="/table-qr"><Icon name="qr_code_2" /><span>Start <span className="tile-full">an </span>Event <span className="tile-full">Card </span>Box</span></Link>
          <Link className="secondary" to="/cards">Send a Digital Card</Link>
        </div>
      </div>
      <Artwork />
    </section>
    <TwoWays />
    <StudioExample />
    <KeepsakeComparison />
    <section className="home-gifts" aria-label="Security and fees">
      <div>
        <article>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2 9h20L12 3 2 9ZM5 11v7m5-7v7m4-7v7m5-7v7M2 21h20" />
          </svg>
          <div><h3>Direct Cash Transfers</h3><p>Guests can send gifts through the services you enable: Cash App, Venmo, Zelle, or PayPal.</p></div>
        </article>
        <article><Icon name="lock" />
          <div><h3>Private Card Access</h3><p>Your card box is private. Share your event link only with the people you invite.</p></div>
        </article>
        <article><Icon name="payments" />
          <div><h3>Zero Recipient Fees</h3><p>TheDigitalCardBox takes no cut of cash gifts. Your payment service may charge its own fees.</p></div>
        </article>
      </div>
    </section>
    <section className="home-milestone">
      <div className="milestone-banner">
        <div><h2>Ready for your next milestone?</h2>
          <p>Create your free Event Card Box or send a digital card in under a minute.</p></div>
        <Link className="primary" to="/table-qr">Create Free Card Box</Link>
      </div>
    </section>
  </div>;
}
