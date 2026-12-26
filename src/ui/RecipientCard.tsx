import type { DesignDocument } from "../modules/design/contracts";
import { CardViewer } from "./CardViewer";
import { DesignCanvas } from "./DesignEditor";
import { SymbolIcon as Icon } from "./HomeArtwork";
import { Link } from "./shared";

type Presentation = {
  design: DesignDocument;
  artUrl?: string;
  gift: { amountMinor: number; service: string } | null;
} & (
  | { mode: "preview" }
  | { mode: "sample" | "received"; deliveryChannel?: "email" | "sms"; senderName: string; recipientName: string; sentAt: string }
);

/** Studio renders the same paper and envelope without a delivery token or a phone number. */
export function RecipientCard(props: Presentation) {
  const { design, artUrl, gift } = props;
  const preview = props.mode === "preview";
  const amount = gift && (gift.amountMinor / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
  return <>
    <section className="sms-bubble" aria-label="Card notification">
      <Icon name={!preview && props.deliveryChannel === "email" ? "mail" : "sms"} />
      <div>
        {preview ? <b>Recipient preview · Nothing sent</b> :
          <b>{props.mode === "sample" ? "Sample text" : props.deliveryChannel === "email" ? "Email" : "Text Message"} · <time dateTime={props.sentAt}>{new Date(props.sentAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</time></b>}
        <p>You’ve received a digital card{gift ? " and a gift note" : ""}{!preview && " from " + props.senderName}! Open the envelope to view your card.</p>
      </div>
    </section>
    <section className="received-paper">
      <div className="between">
        <small><Icon name="celebration" />{design.occasion}</small>
        {gift && <small className="green-badge">{amount} via {gift.service}</small>}
      </div>
      <div className="received-cover">
        <DesignCanvas value={design} artUrl={artUrl} face="front" still />
      </div>
      {!preview && <>
        <small>From {props.senderName}</small>
        <h1>{props.recipientName}, {props.senderName} sent you a card.</h1>
      </>}
      <CardViewer design={design} artUrl={artUrl} sealed nativeFullscreen={!preview}
        sender={preview ? undefined : props.senderName} recipient={preview ? undefined : props.recipientName}
        sentAt={preview ? undefined : props.sentAt} label="Open your card">
        {!preview && <Link to="/send" className="text-link">Reply with a card</Link>}
      </CardViewer>
    </section>
    {gift && <section className="received-gift">
      <div className="between"><h2>A gift arranged separately</h2><b>{amount}</b></div>
      {preview ? <p>This gift note does not move money. Arrange the gift separately through {gift.service}.</p> :
        <p>{props.senderName} chose to arrange {amount} through {gift.service}. Check your own {gift.service === "Zelle" ? "banking" : gift.service} account. TheDigitalCardBox has not confirmed a transfer.</p>}
    </section>}
  </>;
}
