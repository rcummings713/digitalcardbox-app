import { useEffect, useRef, useState } from "react";
import { createDesign, photoLibrary, motionChoices, type DesignDocument, type DesignMotion } from "../modules/design/contracts";
import { foldCard } from "../modules/design/folded-card";
import type { PaymentService } from "../modules/gifts/public";
import { textLimits } from "../modules/limits";
import { RecipientCard } from "./RecipientCard";
import { CardViewer } from "./CardViewer";
import { designArtworkUrl } from "./DesignEditor";
import { uploadStudioPhoto } from "./DesignImages";
import { useFittedBoard } from "./useFittedBoard";
import { StudioIcon, StudioMusic, StudioGifs, gifNames } from "./StudioMedia";
import { HomeLink } from "./shared";
import { MoreMenu } from "./MoreMenu";
import { useStore } from "./state";

export type DeliveryPreview = { phone: string; amount: number; service: PaymentService };
const tools = ["Photos", "GIFs", "Music"] as const;
const papers = { Blush: "#fce9ee", Butter: "#faf1c8", Mint: "#e6f4ec", Sky: "#e6f1fc" };
const photos = [
  { id: "summer2006V2", detail: "20-year throwback", badge: "2006 Throwback" },
  { id: "gradePicnicV2", detail: "Childhood memory", badge: "2nd Grade Picnic" },
  { id: "birthday1996V2", detail: "Retro film shot", badge: "1996 Birthday" },
] as const;
type Photo = (typeof photos)[number]["id"] | "upload";

function photoDesign(photo: Photo, heading: string, badge: string, message: string, background: string, motion: DesignMotion, artId?: string): DesignDocument {
  const base = createDesign("card", "Wedding", "blank");
  return foldCard({
    ...base, motion, background, ...(photo === "upload" ? { artId } : {}),
    images: [{ id: "image-studio", source: photo, panel: "front", fit: "cover", frame: "rounded",
      ...(photo === "upload" ? {} : { focusY: photoLibrary[photo].focusY }),
      x: 6, y: 9, width: 88, height: 49, alt: photo === "upload" ? "" : photoLibrary[photo].label }],
    blocks: [
      ...base.blocks.map(block => {
        if (block.id === "message") return { ...block, text: message };
        if (block.id === "cover-greeting") return { ...block, text: heading, x: 7, y: 70, width: 86, height: 22,
          panel: "front" as const, font: "serif" as const, bold: true, align: "left" as const };
        return block;
      }),
      { id: "occasion-badge", label: "Occasion", text: badge, panel: "front", x: 7, y: 59, width: 86, height: 9, font: "sans", size: 16, align: "left" },
    ],
  });
}

export function StudioStart({ onEdit }: {
  onEdit: (design: DesignDocument, delivery?: DeliveryPreview) => void;
}) {
  const { configuration } = useStore();
  const [fullSize, setFullSize] = useState(true);
  const frame = useFittedBoard(!fullSize);
  const shortcuts = useRef<HTMLElement>(null);
  const options = useRef<HTMLDialogElement>(null);
  const [tool, setTool] = useState<typeof tools[number]>("Photos");
  const songInput = useRef<HTMLInputElement>(null);
  const [gif, setGif] = useState<keyof typeof gifNames>("confetti");
  const [inside, setInside] = useState(false);
  const [heading, setHeading] = useState("Happy Wedding Day, Maya!");
  const [message, setMessage] = useState("Found this 20-year-old photo from 2006! Wishing you both a lifetime of adventures together.");
  const [badge, setBadge] = useState<string>(photos[0].badge);
  const [photo, setPhoto] = useState<Photo>(photos[0].id);
  const [artId, setArtId] = useState<string>();
  const [paper, setPaper] = useState(papers.Blush);
  const [motion, setMotion] = useState<DesignMotion>("rise");
  const [delivery, setDelivery] = useState<DeliveryPreview>({ phone: "", amount: 0, service: "Venmo" });
  // The reference shows an example gift. Only explicit choices enter delivery.
  const [sample, setSample] = useState(true);
  const amount = sample ? 100 : delivery.amount;
  const { service } = delivery;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const recipientPreview = useRef<HTMLDialogElement>(null);
  const [previewing, setPreviewing] = useState(false);
  const active = useRef(true);
  const design = photoDesign(photo, heading, badge, message, paper, motion, artId);
  const selectedPhoto = photo === "upload" ? undefined : photoLibrary[photo];
  useEffect(() => {
    active.current = true;
    const scroll = requestAnimationFrame(() => {
      if (location.hash === "#studio-templates" && !history.state?.gallery?.anchor)
        document.getElementById("studio-templates")?.scrollIntoView();
    });
    return () => { active.current = false; cancelAnimationFrame(scroll); };
  }, []);
  async function upload(file: File) {
    setLoading(true);
    setError("");
    try {
      const result = await uploadStudioPhoto(file, "card", () => active.current);
      if (result) { setSample(false); setPhoto("upload"); setArtId(result.artId); setInside(false); }
    } catch (err) {
      if (active.current) setError(err instanceof Error ? err.message : "Unable to add this photo.");
    } finally {
      if (active.current) setLoading(false);
    }
  }
  function toggleSize() {
    options.current?.close();
    frame.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    setFullSize(!fullSize);
  }
  function showTool(name: typeof tools[number]) {
    setTool(name);
    if (fullSize && window.matchMedia("(max-width: 719px)").matches)
      shortcuts.current?.querySelectorAll("button")[tools.indexOf(name)].focus();
  }
  function chooseAmount(value: number) {
    setSample(false);
    setDelivery({ ...delivery, amount: delivery.amount === value ? 0 : value });
  }
  function chooseService(value: PaymentService) {
    setSample(false);
    setDelivery({ ...delivery, service: value });
  }
  const sizeLabel = fullSize ? "Fit to screen" : "Use full-size controls";
  const openOptions = () => options.current?.showModal();
  function edit(next: DesignDocument) {
    options.current?.close();
    onEdit(next, delivery);
  }
  return <div className="studio-start">
    <button type="button" className="studio-zoom secondary" aria-pressed={fullSize} onClick={toggleSize}>{sizeLabel}</button>
    <div className="studio-frame" ref={frame} data-fit={!fullSize}>
      <div className="studio-board" onChange={() => setSample(false)}>
        <div className="studio-start-bar">
          <div className="studio-title">
            <HomeLink />
            <h1><button type="button" title="Card Studio options" aria-haspopup="dialog" onClick={openOptions}>
              Card Studio · Maya &amp; Leo’s Wedding
            </button></h1>
          </div>
          <div className="switch-pill">
            <button type="button" aria-pressed={!inside} onClick={() => setInside(false)}>Front &amp; Media</button>
            <button type="button" aria-pressed={inside} onClick={() => setInside(true)}>Inside Note</button>
          </div>
          <div className="studio-actions">
            <MoreMenu />
            <CardViewer design={design} artUrl={designArtworkUrl(design)} label="Preview Card" previewSender sealed />
            <button className="primary" type="button" disabled={loading} aria-haspopup="dialog" onClick={() => {
              setPreviewing(true);
              recipientPreview.current?.showModal();
              recipientPreview.current?.scrollTo(0, 0);
            }}><StudioIcon name="Send" />Send a Digital Card</button>
          </div>
        </div>
        <div className="studio-columns">
          <aside className="studio-toolbox" aria-label="Card elements">
            <nav ref={shortcuts} aria-label="Card Studio shortcuts">
              {tools.map(name => <button key={name} type="button" aria-pressed={tool === name}
                onClick={() => setTool(name)}><StudioIcon name={name} />{name}</button>)}
              <a href="#studio-templates"><StudioIcon name="Templates" />Templates</a>
            </nav>
            <div className="studio-fields">
              {tool === "Photos" && <div className="studio-group">
                <div className="between">
                  <h2>Throwback Photos</h2>
                  {configuration.studioUploads ? <label className="photo-upload" title="Upload Your Own Photo">
                    {loading ? "Uploading…" : "Click to swap"}
                    <input type="file" aria-label="Upload Your Own Photo" accept="image/jpeg,image/png,image/webp" disabled={loading}
                      onChange={event => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void upload(file);
                      }} />
                  </label> : <small className="swap-tip">Click to swap</small>}
                </div>
                <p>Add a 20-year-old childhood photo or favorite memory.</p>
                {error && <p role="alert">{error}</p>}
                {photos.map(item => {
                  const { label, url } = photoLibrary[item.id];
                  return <button type="button" className="studio-photo" key={item.id} aria-label={label}
                    disabled={loading} aria-pressed={item.id === photo} onClick={() => {
                      setPhoto(item.id);
                      if (photos.some(choice => choice.badge === badge)) setBadge(item.badge);
                      setInside(false);
                      setSample(false);
                    }}>
                    <img src={url} alt="" />
                    <span>{label}<span>{item.detail}</span></span>
                  </button>;
                })}
              </div>}
              {tool === "GIFs" && <StudioGifs gif={gif} onSelect={setGif} />}
              {tool === "Music" && <div className="studio-group">
                <h2>Music preview</h2>
                <p>Choose a song on this device to preview up to 24 seconds. Music stays on your device and isn’t sent with your card.</p>
                <button className="choice-pill" type="button" onClick={() => songInput.current?.click()}>Choose audio file</button>
              </div>}
              <div className="studio-group">
                <label>Card Headline<input value={heading} maxLength={textLimits.headline} onChange={e => setHeading(e.target.value)} /></label>
                <label>Personal Note<textarea rows={3} value={message} maxLength={textLimits.message} onChange={e => setMessage(e.target.value)} /></label>
              </div>
            </div>
          </aside>
          <section className="studio-live" aria-label="Card canvas">
            <div className="between">
              <button type="button" className="canvas-label" title="Card Studio options" aria-haspopup="dialog" onClick={openOptions}>Live Card Canvas</button>
              <div className="color-options">{Object.entries(papers).map(([name, color]) =>
                <button type="button" key={name} aria-label={name + " paper"} aria-pressed={paper === color}
                  style={{ backgroundColor: color }} onClick={() => { setPaper(color); setSample(false); }} />)}</div>
            </div>
            <article className="card-example" style={{ backgroundColor: paper }}>
              <div className="between">
                <button className="gif-badge" type="button" onClick={() => showTool("GIFs")} title="Preview GIFs">
                  <StudioIcon name="Confetti" />GIF: {gifNames[gif]}
                </button>
                {!!amount && <small className="green-badge" title={sample ? "Example gift" : "Gift note"}>+${amount} via {service}</small>}
              </div>
              {inside ? <div className="studio-note">{message}</div> : <>
                <button type="button" className="studio-photo-frame" title="Open full editor" aria-label="Open full editor" disabled={loading} onClick={() => edit(design)}>
                  <img src={selectedPhoto?.url ?? designArtworkUrl(design)} alt={selectedPhoto?.label ?? "Your photo"}
                    style={selectedPhoto && { objectPosition: `50% ${selectedPhoto.focusY}%` }} />
                  {badge && <small className="photo-caption">{badge}</small>}
                </button>
                <div><h2>{heading}</h2><p>{message}</p></div>
              </>}
              <StudioMusic input={songInput} showMusic={() => showTool("Music")} />
            </article>
          </section>
          <aside className="studio-delivery" aria-label="Gift and delivery">
            <div className="studio-group">
              <div className="between">
                <h2><button type="button" title="More gift options" aria-haspopup="dialog" onClick={openOptions}>Attach Cash Gift</button></h2>
                <b title={sample ? "Example gift" : "Gift note"}>${amount}</b>
              </div>
              <div className="sign-pills">{[25, 50, 100, 150].map(value =>
                <button key={value} type="button" aria-pressed={value === delivery.amount} data-example={sample && value === amount}
                  onClick={() => chooseAmount(value)}>${value}</button>)}</div>
              <span className="method-label">Payment Method</span>
              <div className="sign-pills services">{(["Zelle", "Venmo", "PayPal"] as const).map(value =>
                <button key={value} type="button" aria-pressed={value === service} onClick={() => chooseService(value)}>{value}</button>)}</div>
              {!sample && <p>Gifts are sent separately in your payment app. <button type="button" onClick={openOptions}>More options</button></p>}
            </div>
            <div className="studio-group">
              <h2>Text delivery (optional)</h2>
              <label>Recipient Phone<input type="tel" autoComplete="off" maxLength={24} placeholder="(555) 234-8910"
                value={delivery.phone} onChange={e => setDelivery({ ...delivery, phone: e.target.value })} /></label>
              <div className="sms-example"><b>SMS Preview</b><p>{sample
                ? "“You’ve received a digital card & gift note from jennifer carlson! Click the link to view your card.”"
                : "“You’ve received a digital card! Open your private link to view it.”"}</p></div>
            </div>
          </aside>
        </div>
      </div>
    </div>
    <dialog ref={options} className="studio-options" aria-label="Card Studio options">
      <div className="between"><h2>Card Studio</h2><button className="secondary" type="button" onClick={() => options.current?.close()}>Done</button></div>
      <button className="primary" type="button" disabled={loading} onClick={() => edit(design)}>Open full editor</button>
      <button className="secondary" type="button" onClick={() => edit(createDesign("card", "Wedding", "blank"))}>Create Your Own Card</button>
      <button className="secondary" type="button" onClick={toggleSize}>{sizeLabel}</button>
      <label>Occasion / Badge<input value={badge} maxLength={textLimits.detail} onChange={e => { setBadge(e.target.value); setSample(false); }} /></label>
      <label>Card animation<select value={motion} onChange={e => setMotion(e.target.value as DesignMotion)}>
        {Object.entries(motionChoices).map(([effect, label]) => <option key={effect} value={effect}>{label}</option>)}
      </select></label>
      <button className="choice-pill" type="button" aria-pressed={paper === "#ffffff"} onClick={() => { setSample(false); setPaper("#ffffff"); }}>White paper</button>
      <h3>More gift options</h3>
      <p>Choose an amount to include a gift note. Gifts are sent separately in your payment app.</p>
      <div className="sign-pills">
        <button type="button" aria-pressed={delivery.amount === 200} onClick={() => chooseAmount(200)}>$200</button>
        <button type="button" aria-pressed={service === "Cash App"} onClick={() => chooseService("Cash App")}>Cash App</button>
        <button type="button" onClick={() => chooseAmount(delivery.amount)}>No gift</button>
      </div>
    </dialog>
    <dialog ref={recipientPreview} className="recipient-check received-view" aria-label="Recipient preview"
      onClose={() => setPreviewing(false)}>
      <div className="received-heading">
        <button type="button" className="secondary" autoFocus onClick={() => recipientPreview.current?.close()}>Back</button>
        <button type="button" className="primary" onClick={() => {
          recipientPreview.current?.close();
          onEdit(design, delivery);
        }}>Continue to Edit</button>
      </div>
      {previewing && <div className="received-body">
        <RecipientCard mode="preview" design={design} artUrl={designArtworkUrl(design)}
          gift={delivery.amount ? { amountMinor: delivery.amount * 100, service: delivery.service } : null} />
        <p>Review your $2.99 card and confirm delivery after editing. Music and GIF previews stay in the studio.</p>
      </div>}
    </dialog>
  </div>;
}
