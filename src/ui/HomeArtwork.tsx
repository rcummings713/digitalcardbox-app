/** Local subset of Material Symbols Outlined. Icons accompany text or a labelled control. */
export function SymbolIcon({ name }: { name: string }) {
  return <span aria-hidden="true" className="dcb-symbol" data-symbol={name} />;
}
