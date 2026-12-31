import { csvCell, type Campaign } from "../modules/billing/corporate";
import type { OrderItem } from "./OrderStatus";
export function CampaignReport({
  campaign,
  items,
}: {
  campaign: Campaign;
  items: OrderItem[];
}) {
  const receipts = items.filter(i=>i.acknowledgedAt).length;
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.state, (counts.get(i.state) || 0) + 1);
  function download() {
    const rows = [
      [
        "Cost center",
        "Recipient",
        "Email",
        "Delivery status",
        "Read receipt (UTC)",
      ],
      ...items.map((i) => [
        campaign.department,
        i.name,
        i.email,
        i.state,
        i.acknowledgedAt || "",
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "campaign-report.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  return (
    <section className="direct-panel bulk-fields">
      <h2>{campaign.company}</h2>
      {campaign.department && <p>Cost center · {campaign.department}</p>}
      {campaign.scheduledAt && (
        <p>
          Delivery scheduled from{" "}
          {new Date(campaign.scheduledAt).toLocaleString()}
        </p>
      )}
      <p>
        {Array.from(
          counts,
          ([key, n]) => n + " " + key.replaceAll("_", " "),
        ).join(" · ")}
      </p>
      <p>
        {receipts} voluntary read {receipts === 1 ? "receipt" : "receipts"}.
        Provider acceptance does not confirm delivery.
      </p>
      <button type="button" className="secondary" onClick={download}>
        Download delivery report (CSV)
      </button>
    </section>
  );
}
