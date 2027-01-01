// Minor units. Each tier applies to the entire batch, including the first card.
export const tiers = [
  { name: "Regular", min: 1, rate: 299, range: "1–24" },
  { name: "Team Bulk", min: 25, rate: 219, range: "25–249" },
  { name: "Corporate", min: 250, rate: 169, range: "250–999" },
  { name: "Enterprise", min: 1000, rate: 119, range: "1,000+" },
] as const;
export function estimate(quantity: number, annual = false) {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000)
    throw Error("Choose 1 to 5,000 recipients.");
  const tier = tiers.filter((t) => t.min <= quantity).at(-1)!;
  const rate = annual ? Math.round((tier.rate * 90) / 100) : tier.rate;
  return {
    tier,
    rate,
    total: rate * quantity,
    savings: (tiers[0].rate - rate) * quantity,
  };
}
export const services = [
  "Company branding",
  "Delivery scheduling",
  "Annual credits",
  "Verified sender domain",
  "HR directory sync",
  "SAML single sign-on",
  "Cost centers",
  "Purchase order / net 30",
  "Delivery specialist",
  "Gift allowances",
  "Multiple signers",
];
export type Campaign = {
  company: string;
  department: string;
  quantity: number;
  logo: string;
  senderName?: string;
  scheduledAt?: string;
};
export type Enquiry = {
  id: string;
  company: string;
  email: string;
  quantity: number;
  annual: boolean;
  date: string;
  services: string[];
  created: string;
  state: string;
  design: string;
};
export function csvCell(value: string) {
  return (
    '"' +
    (/^[\s]*[+@=\-\t\r]/.test(value) ? "'" : "") +
    value.replaceAll('"', '""') +
    '"'
  );
}
