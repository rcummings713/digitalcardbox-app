export type Step = {
  minQuantity: number;
  kind: "percent" | "amount" | "price";
  value: number;
};
export function unitPrice(base: number, step?: Omit<Step, "minQuantity">) {
  if (!step) return base;
  const next =
    step.kind === "price"
      ? step.value
      : step.kind === "amount"
        ? base - step.value
        : Math.round((base * (100 - step.value)) / 100);
  return Math.min(base, Math.max(0, next));
}
export function bulkStep(quantity: number, steps: Step[]) {
  return steps
    .filter((s) => quantity >= s.minQuantity)
    .sort((a, b) => b.minQuantity - a.minQuantity)[0];
}
export function cartPrice(
  quantity: number,
  unitMinor: number,
  promotion?: { amount: number; code: string },
  bulk?: { steps: Step[]; label: string; id: string },
) {
  const step = bulkStep(quantity, bulk?.steps || []);
  const bulkPrice = unitPrice(unitMinor, step);
  const code = promotion && promotion.amount < bulkPrice ? promotion : null;
  const totalMinor = quantity * (code?.amount ?? bulkPrice);
  const subtotalMinor = quantity * unitMinor;
  const next = bulk?.steps
    .filter(
      (s) =>
        s.minQuantity > quantity &&
        unitPrice(unitMinor, s) < (code?.amount ?? bulkPrice),
    )
    .sort((a, b) => a.minQuantity - b.minQuantity)[0];
  return {
    quantity,
    unitMinor,
    subtotalMinor,
    totalMinor,
    discount:
      subtotalMinor > totalMinor
        ? {
            minor: subtotalMinor - totalMinor,
            source: code ? ("promotion" as const) : ("bulk" as const),
            label: code?.code || bulk?.label,
            bulkId: code ? null : bulk?.id,
          }
        : null,
    nextStep: next
      ? {
          addCards: next.minQuantity - quantity,
          label: bulk?.label,
          unitMinor: unitPrice(unitMinor, next),
        }
      : null,
    unusedCode: !!promotion && !code,
  };
}
