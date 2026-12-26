import { useEffect, useRef, useState } from "react";
import { createDesign, designPhotos, motionChoices, type DesignDocument, type DesignMotion } from "../modules/design/contracts";
import { foldCard } from "../modules/design/folded-card";
import { paymentServices, type PaymentService } from "../modules/gifts/public";
import { textLimits } from "../modules/limits";
import { RecipientCard } from "./RecipientCard";
import { CardViewer } from "./CardViewer";
import { designArtworkUrl } from "./DesignEditor";
import { uploadStudioPhoto } from "./DesignImages";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { Link } from "./shared";
import { useStore } from "./state";

export type DeliveryPreview = { phone: string; amount: number; service: PaymentService };
const tools = [["photo_library", "Photos"], ["auto_awesome", "Effects"], ["text_fields", "Text"], ["style", "Templates"]];
const papers = { White: "#ffffff", Blush: "#fce9ee", Butter: "#faf1c8", Sky: "#e6f1fc", Mint: "#e6f4ec" };
const photos = ["celebration", "weddingTable", "birthdayCake"] as const;
type Photo = keyof typeof designPhotos | "upload";

function photoDesign(photo: Photo, heading: string, badge: string, message: string, background: string, motion: DesignMotion, artId?: string): DesignDocument {
  const base = createDesign("card", "Wedding", "blank");
  return foldCard({
    ...base, motion, background, ...(photo === "upload" ? { artId } : {}),
    images: [{ id: "image-studio", source: photo, panel: "front", fit: "cover", frame: "rounded",
      x: 6, y: 9, width: 88, height: 49, alt: photo === "upload" ? "" : designPhotos[photo].label }],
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
  const [tool, setTool] = useState("Photos");
  const [inside, setInside] = useState(false);
  const [heading, setHeading] = useState("Happy Wedding Day, Maya!");
  const [message, setMessage] = useState("Wishing you both a lifetime of adventures together.");
  const [badge, setBadge] = useState("Wedding Day");
  const [photo, setPhoto] = useState<Photo>("celebration");
  const [artId, setArtId] = useState<string>();
  const [paper, setPaper] = useState(papers.Blush);
  const [motion, setMotion] = useState<DesignMotion>("rise");
  const [delivery, setDelivery] = useState<DeliveryPreview>({ phone: "", amount: 0, service: "Cash App" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const recipientPreview = useRef<HTMLDialogElement>(null);
  const [previewing, setPreviewing] = useState(false);
  const active = useRef(true);
  const design = photoDesign(photo, heading, badge, message, paper, motion, artId);
  const source = photo === "upload" ? designArtworkUrl(design) : designPhotos[photo].url;
  useEffect(() => {
    active.current = true;
    const frame = requestAnimationFrame(() => {
      if (location.hash === "#studio-templates" && !history.state?.gallery?.anchor)
        document.getElementById("studio-templates")?.scrollIntoView();
    });
    return () => { active.current = false; cancelAnimationFrame(frame); };
  }, []);
  async function upload(file: File) {
    setLoading(true);
    setError("");
    try {
      const result = await uploadStudioPhoto(file, "card", () => active.current);
      if (result) { setPhoto("upload"); setArtId(result.artId); setInside(false); }
    } catch (err) {
      if (active.current) setError(err instanceof Error ? err.message : "Unable to add this photo.");
    } finally {
      if (active.current) setLoading(false);
    }
  }
  function changePhoto(name: typeof photos[number]) {
    setPhoto(name);
    setInside(false);
  }
  const startBlank = () => onEdit(createDesign("card", "Wedding", "blank"), delivery);
  return <div className="studio-start">
    <div className="studio-start-bar">
      <div className="studio-width">
        <Link to="/"><Icon name="arrow_back" />Home</Link>
        <h1><Icon name="mail" />Card Studio</h1>
        <div className="switch-pill">
          <button type="button" aria-pressed={!inside} onClick={() => setInside(false)}>Front &amp; Media</button>
          <button type="button" aria-pressed={inside} onClick={() => setInside(true)}>Inside Note</button>
        </div>
        <button className="secondary start-fresh" type="button" onClick={startBlank}><Icon name="add_circle" />Create Your Own Card</button>
        <a className="secondary" href="#studio-templates"><Icon name="style" />Templates</a>
        <CardViewer design={design} artUrl={designArtworkUrl(design)} label="Preview Card" previewSender sealed />
        <button className="primary" type="button" disabled={loading} aria-haspopup="dialog" onClick={() => {
          setPreviewing(true);
          recipientPreview.current?.showModal();
          recipientPreview.current?.scrollTo(0, 0);
        }}><Icon name="send" />Send Card &amp; Gift</button>
      </div>
    </div>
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
        <p>Review your $2.99 card and confirm delivery after editing.</p>
      </div>}
    </dialog>
    <div className="studio-width studio-columns">
      <aside className="studio-toolbox" aria-label="Card elements">
        <nav aria-label="Card Studio shortcuts">{tools.map(([icon, name]) =>
          <button key={name} type="button" aria-pressed={tool === name} onClick={() => {
            if (name === "Templates") document.getElementById("studio-templates")?.scrollIntoView();
            else setTool(name);
          }}><Icon name={icon} />{name}</button>)}</nav>
        <div className="studio-fields">
          {tool === "Photos" && <>
            <div className="photo-intro"><h2>Throwback Photos</h2>
              <p>{configuration.studioUploads ? "Pick a photo or add your own." : "Pick a photo for your card."}</p></div>
            {configuration.studioUploads && <label className="photo-upload">
              <Icon name="add_photo_alternate" />{loading ? "Uploading…" : "Upload Your Own Photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading} onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void upload(file);
              }} /></label>}
            {error && <p role="alert">{error}</p>}
            {photos.map(name => <button type="button" className="studio-photo" key={name} aria-label={designPhotos[name].label} title={designPhotos[name].label} disabled={loading} aria-pressed={name === photo}
              onClick={() => changePhoto(name)}><img src={designPhotos[name].url} alt="" /><span>{designPhotos[name].label}</span></button>)}
          </>}
          {tool === "Effects" && <>
            <h2>Card animation</h2>
            {Object.entries(motionChoices).map(([effect,label]) =>
              <button key={effect} type="button" className="choice-pill" aria-pressed={motion === effect} onClick={() => setMotion(effect as DesignMotion)}>{label}</button>)}
          </>}
          {tool === "Text" && <h2>Card text</h2>}
          <label>Occasion / Badge<input value={badge} maxLength={textLimits.detail} onChange={e => setBadge(e.target.value)} /></label>
          <label>Card Headline<input value={heading} maxLength={textLimits.headline} onChange={e => setHeading(e.target.value)} /></label>
          <label>Personal Note<textarea rows={3} value={message} maxLength={textLimits.message} onChange={e => setMessage(e.target.value)} /></label>
        </div>
      </aside>
      <section className="studio-live" aria-label="Card canvas">
        <div className="between"><small>Live Card Canvas</small>
          <div className="color-options">{Object.entries(papers).map(([name, color]) => <button type="button" key={name} aria-label={name + " paper"}
            aria-pressed={paper === color} style={{ backgroundColor: color }} onClick={() => setPaper(color)} />)}</div>
        </div>
        <article className="card-example" style={{ backgroundColor: paper }}>
          <div className="between"><small><Icon name="auto_awesome" />{motionChoices[motion]}</small>
            {!!delivery.amount && <small className="green-badge">${delivery.amount} via {delivery.service}</small>}</div>
          {inside ? <div className="studio-note">{message}</div> : <>
            <div className="studio-photo-frame">
              <img src={source} alt={photo === "upload" ? "Your photo" : designPhotos[photo].label} />
              {badge && <small className="photo-caption">{badge}</small>}
            </div>
            <div><h2>{heading}</h2><p>{message}</p></div>
          </>}
          <button type="button" className="audio-row" disabled={loading} onClick={() => onEdit(design, delivery)}>
            <Icon name="edit" />Open full editor<Icon name="tune" /></button>
        </article>
      </section>
      <aside className="studio-delivery" aria-label="Gift and delivery">
        <div className="between"><h2>Optional Cash Gift</h2><b>${delivery.amount}</b></div>
        <div className="sign-pills">{[25,50,100,200].map(amount =>
          <button key={amount} type="button" aria-pressed={amount === delivery.amount} onClick={() =>
            setDelivery({ ...delivery, amount: amount === delivery.amount ? 0 : amount })}>${amount}</button>)}</div>
        <b>Payment Method</b>
        <div className="sign-pills services">{paymentServices.map(service =>
          <button key={service} type="button" aria-pressed={service === delivery.service} onClick={() => setDelivery({ ...delivery, service })}>{service}</button>)}</div>
        <p>Gifts are sent separately in your payment app.</p>
        <h2>Text as Ecard</h2>
        <label>Recipient Phone<input type="tel" autoComplete="off" maxLength={24} placeholder="(555) 234-8910" value={delivery.phone}
          onChange={e => setDelivery({ ...delivery, phone: e.target.value })} /></label>
        <div className="sms-example"><b>SMS Preview</b><p>“You’ve received a digital card! Open your private link to view it.”</p></div>
        <p>Cards are $2.99 to send. Review and confirm delivery after editing.</p>
        <button className="primary" type="button" disabled={loading} onClick={() => onEdit(design, delivery)}>Continue to Edit</button>
      </aside>
    </div>
  </div>;
}
