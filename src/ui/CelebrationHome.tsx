import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ProfileMenu } from "./ProfileMenu";
import { useStore } from "./state";
import { Link } from "./shared";
import { SymbolIcon as Icon } from "./HomeArtwork";

const journeys = [
  {
    title: "Hosting an Event", icon: "qr_code_2", heading: "The Digital Card Box & QR Code",
    steps: [
      ["qr_code_2", "Create your Event Box & printable QR code", "Spin up a custom Event Box in seconds and download a printable QR code for reception tables, welcome signs, or e-invites."],
      ["redeem", "Guests scan to send cards + cash gifts", "Guests point their phone camera and send a personalized card with a cash gift—no paper envelopes, no last-minute ATM runs."],
      ["inventory_2", "Save every card forever in your Box", "Every photo, note, and gift lands neatly in your private Digital Card Box so nothing gets lost during cleanup."],
    ],
  },
  {
    title: "Sending a One-Off Gift", icon: "sms", heading: "Individual SMS Ecards & Cash Gifts",
    steps: [
      ["auto_awesome", "Design a personal card", "Add a photo and message. Choose your paper, seal and envelope."],
      ["sms", "Enter their phone number", "Review your $2.99 card and send it to a US mobile number. Gifts are optional."],
      ["bookmark_heart", "They open their card", "A private link opens the envelope. They can turn the pages and reply."],
    ],
  },
];

function CardBoxTiles() {
  return <div className="box-tiles" aria-hidden="true">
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
          <img src="/images/home-wedding.png" alt="" fetchPriority="high" />
          <span><Icon name="qr_code_2" />Table QR Sign</span>
        </div>
        <div className="between"><b>Maya &amp; Leo’s<br /> Wedding</b><small>Scan to<br /> Sign</small></div>
      </div>
      <Link to="/card-vault" className="home-vault" aria-label="Explore the sample Digital Card Box">
        <div className="between" aria-hidden="true"><b>Your Digital Card Box</b><small>3 Events</small></div>
        <CardBoxTiles />
      </Link>
    </div>
    <div className="phone-wrap">
      <div className="home-phone">
        <div className="phone-card" aria-hidden="true">
          <b>Happy 30th, Jordan!</b>
          <small className="green-badge"><Icon name="payments" /> $100 Cash Gift</small>
          <img src="/images/home-birthday.png" alt="" />
          <strong>“Still the life of every<br /> party since 1996!”</strong>
        </div>
        <button className="audio-row audit-video-toggle" type="button" aria-label={playing ? "Pause walkthrough" : "Play walkthrough"} title="Wedding sign walkthrough" onClick={toggle}>
          {show ? <><Icon name={playing ? "pause" : "play_arrow"} /><span>{playing ? "Pause" : "Play"} walkthrough</span></>
            : <><span className="note-icon" aria-hidden="true">♪</span><span aria-hidden="true">Birthday Anthem · 0:18</span></>}<Icon name="graphic_eq" />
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
        <div className="step-panels">{active.steps.map(([icon, title, text], i) =>
          <article key={icon}><Icon name={icon} /><h3>{i + 1}. {title}</h3><p>{text}</p></article>)}</div>
      </div>
    </div>
  </section>;
}

/** Scale the home and QR layouts as units to preserve the reference line breaks. */
export function ScaledLayout({ children, route, qr }: { children: ReactNode; route: string; qr: boolean }) {
  const { account } = useStore();
  const frame = useRef<HTMLDivElement>(null);
  const [fullSize, setFullSize] = useState(false);
  useLayoutEffect(() => {
    const viewport = frame.current!;
    const board = viewport.firstElementChild as HTMLElement;
    const fit = () => {
      const scale = viewport.getBoundingClientRect().width / board.offsetWidth;
      if (!scale) return;
      board.style.transform = `scale(${scale})`;
      board.style.setProperty("--home-tap", `${32 / scale}px`);
      viewport.style.height = `${board.offsetHeight * scale}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    // The frame height is an output of fit(). Observing it again can trigger a
    // resize loop in WebKit when a phone rotates.
    observer.observe(board);
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      observer.disconnect();
    };
  }, [qr]);
  return <>
    {qr && <button type="button" className="qr-zoom secondary" aria-pressed={fullSize}
      onClick={() => {
        const help = frame.current?.querySelector("details.print-help");
        help?.removeAttribute("open");
        frame.current?.scrollTo(0, 0);
        window.scrollTo(0, 0);
        setFullSize(!fullSize);
      }}>{fullSize ? "Fit to screen" : "Use full-size controls"}</button>}
    <div className="home-frame" ref={frame}>
      <div className="home-board">
        <header className="site-header home-header">
          <Link to="/" className="home-brand" aria-label="TheDigitalCardBox home">
            <Icon name="mail" />TheDigitalCardBox
          </Link>
          <nav aria-label="Main navigation">
            <Link to="/how-it-works">How It Works</Link>
            <Link to="/table-qr" aria-current={qr ? "page" : undefined}>Event QR Boxes</Link>
            <Link to="/cards">Send a Digital Card</Link>
            <Link to="/pricing">Pricing</Link>
          </nav>
          {account ? <ProfileMenu route={route} /> : <div className="home-signin">
            <Link to="/auth/sign-in" className="secondary">Log In</Link>
            <Link to={qr ? "/start" : "/table-qr"} className="primary">Create Free Card Box</Link>
          </div>}
        </header>
        {children}
      </div>
    </div>
  </>;
}

export function CelebrationHome() {
  return <div className="audit-home celebration">
    <section className="celebration-hero">
      <div className="home-intro">
        <h1>Every card, every<br /> milestone, kept<br /> forever—zero clutter.</h1>
        <p>Replace the physical party card box with a custom event QR code, or text a personalized multimedia card with cash in seconds. No apps to download.</p>
        <div className="celebration-actions">
          <Link className="primary" to="/table-qr"><Icon name="qr_code_2" />Start an Event Card Box</Link>
          <Link className="secondary" to="/cards">Send a One-Off Card</Link>
        </div>
      </div>
      <Artwork />
    </section>
    <TwoWays />
  </div>;
}
